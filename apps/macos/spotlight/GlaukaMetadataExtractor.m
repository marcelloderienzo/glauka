#import "GlaukaMetadataExtractor.h"

#import <CoreServices/CoreServices.h>
#import <errno.h>
#import <fcntl.h>
#import <stdlib.h>
#import <sys/stat.h>
#import <unistd.h>

static const size_t kGlaukaMaxFileBytes = 25u * 1024u * 1024u;
static const NSUInteger kGlaukaMaxNodes = 50000u;
static const NSUInteger kGlaukaMaxTabs = 100u;
static const NSUInteger kGlaukaMaxTitleChars = 256u;
static const NSUInteger kGlaukaMaxFieldChars = 32768u;
static const NSUInteger kGlaukaMaxTextChars = 512u * 1024u;
static const NSUInteger kGlaukaMaxKeywords = 256u;
static const NSUInteger kGlaukaMaxKeywordChars = 64u;
static const NSUInteger kGlaukaMaxBase64Run = 200u;

typedef struct {
    NSUInteger visitedNodes;
    BOOL textTruncated;
} GlaukaExtractState;

static inline BOOL GlaukaIsBase64Char(unichar c) {
    return (c >= 'A' && c <= 'Z') ||
           (c >= 'a' && c <= 'z') ||
           (c >= '0' && c <= '9') ||
           c == '+' || c == '/' || c == '=' || c == '_' || c == '-';
}

static BOOL GlaukaHasLongBase64Run(NSString *line) {
    NSUInteger len = line.length;
    if (len < kGlaukaMaxBase64Run) {
        return NO;
    }
    unichar chunk[512];
    NSUInteger run = 0;
    NSUInteger pos = 0;
    while (pos < len) {
        NSUInteger take = len - pos;
        if (take > 512u) {
            take = 512u;
        }
        [line getCharacters:chunk range:NSMakeRange(pos, take)];
        for (NSUInteger i = 0; i < take; i++) {
            if (GlaukaIsBase64Char(chunk[i])) {
                run++;
                if (run >= kGlaukaMaxBase64Run) {
                    return YES;
                }
            } else {
                run = 0;
            }
        }
        pos += take;
    }
    return NO;
}

static BOOL GlaukaIsUnsafeTextLine(NSString *trimmed) {
    if (trimmed.length == 0) {
        return YES;
    }
    if ([trimmed rangeOfString:@"data:"
                       options:(NSCaseInsensitiveSearch | NSAnchoredSearch)].location != NSNotFound) {
        return YES;
    }
    if ([trimmed rangeOfString:@"<svg"
                       options:(NSCaseInsensitiveSearch | NSAnchoredSearch)].location != NSNotFound) {
        return YES;
    }
    if ([trimmed rangeOfString:@"<?xml"
                       options:(NSCaseInsensitiveSearch | NSAnchoredSearch)].location != NSNotFound) {
        return YES;
    }
    if ([trimmed rangeOfString:@";base64,"
                       options:NSCaseInsensitiveSearch].location != NSNotFound) {
        return YES;
    }
    if (GlaukaHasLongBase64Run(trimmed)) {
        return YES;
    }
    return NO;
}

static NSString *GlaukaTruncateSafe(NSString *value, NSUInteger maxChars) {
    if (value.length <= maxChars) {
        return value;
    }
    NSUInteger end = maxChars;
    if (end > 0 && end < value.length) {
        NSRange seq = [value rangeOfComposedCharacterSequenceAtIndex:end];
        if (seq.location < end) {
            end = seq.location;
        }
    }
    return [value substringToIndex:end];
}

static NSString *GlaukaStripControlChars(NSString *input, BOOL collapseWhitespace) {
    NSUInteger len = input.length;
    if (len == 0) {
        return @"";
    }
    NSMutableString *out = [NSMutableString stringWithCapacity:len];
    BOOL pendingSpace = NO;
    unichar chunk[512];
    NSUInteger pos = 0;
    while (pos < len) {
        NSUInteger take = len - pos;
        if (take > 512u) {
            take = 512u;
        }
        [input getCharacters:chunk range:NSMakeRange(pos, take)];
        for (NSUInteger i = 0; i < take; i++) {
            unichar c = chunk[i];
            if (collapseWhitespace && (c == ' ' || c == '\t' || c == '\n' || c == '\r')) {
                if (out.length > 0) {
                    pendingSpace = YES;
                }
                continue;
            }
            if (c < 0x20u && c != '\t') {
                if (collapseWhitespace && out.length > 0) {
                    pendingSpace = YES;
                }
                continue;
            }
            if (c == 0x7Fu) {
                continue;
            }
            if (pendingSpace) {
                [out appendString:@" "];
                pendingSpace = NO;
            }
            [out appendFormat:@"%C", c];
        }
        pos += take;
    }
    return [out stringByTrimmingCharactersInSet:[NSCharacterSet whitespaceAndNewlineCharacterSet]];
}

static NSString *GlaukaSanitizeSingleLine(id raw, NSUInteger maxChars) {
    if (![raw isKindOfClass:[NSString class]]) {
        return nil;
    }
    NSString *source = (NSString *)raw;
    if (source.length == 0) {
        return nil;
    }
    // Check raw trimmed prefix first so multi-line data URIs/SVGs are dropped completely.
    NSString *rawTrimmed = [source stringByTrimmingCharactersInSet:[NSCharacterSet whitespaceAndNewlineCharacterSet]];
    if (GlaukaIsUnsafeTextLine(rawTrimmed)) {
        return nil;
    }
    NSString *cleaned = GlaukaStripControlChars(rawTrimmed, YES);
    if (GlaukaIsUnsafeTextLine(cleaned)) {
        return nil;
    }
    cleaned = GlaukaTruncateSafe(cleaned, maxChars);
    return cleaned.length > 0 ? cleaned : nil;
}

static void GlaukaAppendText(id raw,
                             NSMutableString *buffer,
                             GlaukaExtractState *state) {
    if (state->textTruncated || ![raw isKindOfClass:[NSString class]]) {
        return;
    }
    NSString *source = (NSString *)raw;
    if (source.length == 0) {
        return;
    }
    if (source.length > kGlaukaMaxFieldChars) {
        // Check prefix before slicing so a multi-megabyte data URI or SVG cannot leak a tail.
        NSString *prefix = [source substringToIndex:MIN(source.length, (NSUInteger)64u)];
        NSString *trimmedPrefix = [prefix stringByTrimmingCharactersInSet:[NSCharacterSet whitespaceAndNewlineCharacterSet]];
        if ([trimmedPrefix rangeOfString:@"data:"
                                 options:(NSCaseInsensitiveSearch | NSAnchoredSearch)].location != NSNotFound ||
            [trimmedPrefix rangeOfString:@"<svg"
                                 options:(NSCaseInsensitiveSearch | NSAnchoredSearch)].location != NSNotFound ||
            [trimmedPrefix rangeOfString:@"<?xml"
                                 options:(NSCaseInsensitiveSearch | NSAnchoredSearch)].location != NSNotFound) {
            return;
        }
        source = GlaukaTruncateSafe(source, kGlaukaMaxFieldChars);
    }

    NSString *normalized = [source stringByReplacingOccurrencesOfString:@"\r\n" withString:@"\n"];
    normalized = [normalized stringByReplacingOccurrencesOfString:@"\r" withString:@"\n"];
    NSArray<NSString *> *lines = [normalized componentsSeparatedByString:@"\n"];

    for (NSString *line in lines) {
        if (buffer.length >= kGlaukaMaxTextChars) {
            state->textTruncated = YES;
            return;
        }
        NSString *trimmed = [line stringByTrimmingCharactersInSet:[NSCharacterSet whitespaceAndNewlineCharacterSet]];
        if (GlaukaIsUnsafeTextLine(trimmed)) {
            continue;
        }
        NSString *cleaned = GlaukaStripControlChars(trimmed, NO);
        if (GlaukaIsUnsafeTextLine(cleaned)) {
            continue;
        }
        NSUInteger sepLen = buffer.length > 0 ? 1u : 0u;
        if (buffer.length + sepLen >= kGlaukaMaxTextChars) {
            state->textTruncated = YES;
            return;
        }
        NSUInteger remaining = kGlaukaMaxTextChars - buffer.length - sepLen;
        NSString *piece = GlaukaTruncateSafe(cleaned, remaining);
        if (piece.length == 0) {
            continue;
        }
        if (sepLen > 0) {
            [buffer appendString:@"\n"];
        }
        [buffer appendString:piece];
        if (piece.length < cleaned.length) {
            state->textTruncated = YES;
            return;
        }
    }
}

static void GlaukaAddKeyword(id raw,
                             NSMutableArray<NSString *> *keywords,
                             NSMutableSet<NSString *> *seenKeywordsLower) {
    if (keywords.count >= kGlaukaMaxKeywords) {
        return;
    }
    NSString *clean = GlaukaSanitizeSingleLine(raw, kGlaukaMaxKeywordChars);
    if (clean.length == 0) {
        return;
    }
    NSString *key = [clean lowercaseString];
    if ([seenKeywordsLower containsObject:key]) {
        return;
    }
    [seenKeywordsLower addObject:key];
    [keywords addObject:clean];
}

static void GlaukaAddKeywordsFromArray(id rawArray,
                                       NSMutableArray<NSString *> *keywords,
                                       NSMutableSet<NSString *> *seenKeywordsLower) {
    if (![rawArray isKindOfClass:[NSArray class]]) {
        return;
    }
    for (id item in (NSArray *)rawArray) {
        if (keywords.count >= kGlaukaMaxKeywords) {
            break;
        }
        GlaukaAddKeyword(item, keywords, seenKeywordsLower);
    }
}

static void GlaukaExtractBoundariesArray(id rawBoundaries,
                                         NSMutableString *buffer,
                                         GlaukaExtractState *state) {
    if (![rawBoundaries isKindOfClass:[NSArray class]]) {
        return;
    }
    for (id item in (NSArray *)rawBoundaries) {
        if (state->textTruncated) {
            break;
        }
        if (![item isKindOfClass:[NSDictionary class]]) {
            continue;
        }
        NSDictionary *b = (NSDictionary *)item;
        id enabled = b[@"enabled"];
        if ([enabled isKindOfClass:[NSNumber class]] && ![(NSNumber *)enabled boolValue]) {
            continue;
        }
        id title = b[@"title"];
        if (![title isKindOfClass:[NSString class]]) {
            title = b[@"label"];
        }
        GlaukaAppendText(title, buffer, state);
    }
}

static void GlaukaExtractTree(id rawRoot,
                              NSMutableString *buffer,
                              NSMutableArray<NSString *> *keywords,
                              NSMutableSet<NSString *> *seenKeywordsLower,
                              GlaukaExtractState *state) {
    if (![rawRoot isKindOfClass:[NSDictionary class]]) {
        return;
    }
    NSMutableArray<NSDictionary *> *stack = [NSMutableArray arrayWithObject:(NSDictionary *)rawRoot];
    while (stack.count > 0 && state->visitedNodes < kGlaukaMaxNodes) {
        NSDictionary *node = [stack lastObject];
        [stack removeLastObject];
        state->visitedNodes++;

        GlaukaAppendText(node[@"text"], buffer, state);

        id notes = node[@"notes"];
        if (![notes isKindOfClass:[NSString class]]) {
            notes = node[@"note"];
        }
        GlaukaAppendText(notes, buffer, state);

        id boundary = node[@"boundary"];
        if ([boundary isKindOfClass:[NSDictionary class]]) {
            NSDictionary *bDict = (NSDictionary *)boundary;
            id enabled = bDict[@"enabled"];
            if ([enabled isKindOfClass:[NSNumber class]] && [(NSNumber *)enabled boolValue]) {
                GlaukaAppendText(bDict[@"title"], buffer, state);
            }
        }

        id knowledge = node[@"knowledge"];
        if ([knowledge isKindOfClass:[NSDictionary class]]) {
            NSDictionary *kDict = (NSDictionary *)knowledge;
            GlaukaAddKeywordsFromArray(kDict[@"tags"], keywords, seenKeywordsLower);

            id fields = kDict[@"fields"];
            if ([fields isKindOfClass:[NSDictionary class]]) {
                NSDictionary *fDict = (NSDictionary *)fields;
                NSArray<NSString *> *sortedKeys = [[fDict allKeys] sortedArrayUsingComparator:^NSComparisonResult(id a, id b) {
                    NSString *sa = [a isKindOfClass:[NSString class]] ? (NSString *)a : @"";
                    NSString *sb = [b isKindOfClass:[NSString class]] ? (NSString *)b : @"";
                    return [sa compare:sb];
                }];
                for (id key in sortedKeys) {
                    if (state->textTruncated) {
                        break;
                    }
                    id entry = fDict[key];
                    if ([entry isKindOfClass:[NSDictionary class]]) {
                        NSDictionary *eDict = (NSDictionary *)entry;
                        id entryType = eDict[@"type"];
                        if ([entryType isKindOfClass:[NSString class]] &&
                            [(NSString *)entryType isEqualToString:@"text"]) {
                            GlaukaAppendText(eDict[@"value"], buffer, state);
                        }
                    } else if ([entry isKindOfClass:[NSString class]]) {
                        GlaukaAppendText(entry, buffer, state);
                    }
                }
            }
            GlaukaAppendText(kDict[@"dailyKey"], buffer, state);
        }

        GlaukaAddKeywordsFromArray(node[@"tags"], keywords, seenKeywordsLower);

        id sourceRefs = node[@"sourceRefs"];
        if ([sourceRefs isKindOfClass:[NSArray class]]) {
            for (id ref in (NSArray *)sourceRefs) {
                if (state->textTruncated) {
                    break;
                }
                if (![ref isKindOfClass:[NSDictionary class]]) {
                    continue;
                }
                NSDictionary *rDict = (NSDictionary *)ref;
                GlaukaAppendText(rDict[@"title"], buffer, state);
                GlaukaAppendText(rDict[@"quote"], buffer, state);
            }
        }

        id children = node[@"children"];
        if ([children isKindOfClass:[NSArray class]]) {
            NSArray *childArray = (NSArray *)children;
            for (NSInteger i = (NSInteger)childArray.count - 1; i >= 0; i--) {
                id child = childArray[(NSUInteger)i];
                if ([child isKindOfClass:[NSDictionary class]]) {
                    [stack addObject:(NSDictionary *)child];
                }
            }
        }
    }
}

static void GlaukaExtractRelationships(id rawRelationships,
                                       NSMutableString *buffer,
                                       GlaukaExtractState *state) {
    if (![rawRelationships isKindOfClass:[NSArray class]]) {
        return;
    }
    for (id rel in (NSArray *)rawRelationships) {
        if (state->textTruncated) {
            break;
        }
        if (![rel isKindOfClass:[NSDictionary class]]) {
            continue;
        }
        GlaukaAppendText(((NSDictionary *)rel)[@"label"], buffer, state);
    }
}

static void GlaukaExtractStudyCards(id rawCards,
                                    NSMutableString *buffer,
                                    GlaukaExtractState *state) {
    if (![rawCards isKindOfClass:[NSArray class]]) {
        return;
    }
    for (id card in (NSArray *)rawCards) {
        if (state->textTruncated) {
            break;
        }
        if (![card isKindOfClass:[NSDictionary class]]) {
            continue;
        }
        NSDictionary *cDict = (NSDictionary *)card;
        id question = cDict[@"question"];
        if (![question isKindOfClass:[NSString class]]) {
            question = cDict[@"front"];
        }
        id answer = cDict[@"answer"];
        if (![answer isKindOfClass:[NSString class]]) {
            answer = cDict[@"back"];
        }
        GlaukaAppendText(question, buffer, state);
        GlaukaAppendText(answer, buffer, state);
    }
}

static void GlaukaExtractImagesMetadata(id rawImages,
                                        NSMutableString *buffer,
                                        GlaukaExtractState *state) {
    if (![rawImages isKindOfClass:[NSArray class]]) {
        return;
    }
    for (id img in (NSArray *)rawImages) {
        if (state->textTruncated) {
            break;
        }
        if (![img isKindOfClass:[NSDictionary class]]) {
            continue;
        }
        NSDictionary *iDict = (NSDictionary *)img;
        // Strictly ignore src / dataUrl / base64 payloads; read user captions and hotspot labels only.
        GlaukaAppendText(iDict[@"caption"], buffer, state);
        id hotspots = iDict[@"studyHotspots"];
        if ([hotspots isKindOfClass:[NSArray class]]) {
            for (id hotspot in (NSArray *)hotspots) {
                if (state->textTruncated) {
                    break;
                }
                if (![hotspot isKindOfClass:[NSDictionary class]]) {
                    continue;
                }
                GlaukaAppendText(((NSDictionary *)hotspot)[@"label"], buffer, state);
            }
        }
    }
}

static void GlaukaExtractScopeExtras(NSDictionary *scope,
                                     NSMutableString *buffer,
                                     NSMutableArray<NSString *> *keywords,
                                     NSMutableSet<NSString *> *seenKeywordsLower,
                                     GlaukaExtractState *state) {
    id floatingRoots = scope[@"floatingRoots"];
    if ([floatingRoots isKindOfClass:[NSArray class]]) {
        for (id floater in (NSArray *)floatingRoots) {
            if (state->visitedNodes >= kGlaukaMaxNodes) {
                break;
            }
            GlaukaExtractTree(floater, buffer, keywords, seenKeywordsLower, state);
        }
    }
    GlaukaExtractBoundariesArray(scope[@"boundaries"], buffer, state);
    GlaukaExtractRelationships(scope[@"relationships"], buffer, state);
    GlaukaExtractStudyCards(scope[@"studyCards"], buffer, state);
    GlaukaExtractStudyCards(scope[@"flashcards"], buffer, state);
    GlaukaExtractImagesMetadata(scope[@"images"], buffer, state);
}

static NSData *GlaukaSliceJSONObjectData(NSData *data) {
    NSUInteger len = data.length;
    if (len <= 2u || len > kGlaukaMaxFileBytes) {
        return nil;
    }
    const uint8_t *bytes = (const uint8_t *)data.bytes;
    NSUInteger bomOffset = 0;
    if (len >= 3u && bytes[0] == 0xEFu && bytes[1] == 0xBBu && bytes[2] == 0xBFu) {
        bomOffset = 3u;
    }
    NSUInteger pos = bomOffset;
    while (pos < len) {
        uint8_t b = bytes[pos];
        if (b == ' ' || b == '\t' || b == '\r' || b == '\n') {
            pos++;
            continue;
        }
        break;
    }
    if (pos >= len || bytes[pos] != '{') {
        return nil;
    }
    if (bomOffset > 0u) {
        return [data subdataWithRange:NSMakeRange(bomOffset, len - bomOffset)];
    }
    return data;
}

static BOOL GlaukaIsEncryptedDictionary(NSDictionary *dict) {
    id schema = dict[@"schema"];
    if ([schema isKindOfClass:[NSString class]] &&
        [(NSString *)schema isEqualToString:@"GlaukaEncryptedFile-v1"]) {
        return YES;
    }
    if (dict[@"root"] == nil &&
        dict[@"tabs"] == nil &&
        dict[@"project"] == nil &&
        dict[@"bytes"] == nil &&
        [dict[@"salt"] isKindOfClass:[NSString class]] &&
        [dict[@"iv"] isKindOfClass:[NSString class]] &&
        [dict[@"data"] isKindOfClass:[NSString class]]) {
        return YES;
    }
    return NO;
}

static NSDictionary *GlaukaParseJSONObject(NSData *data) {
    NSData *payload = GlaukaSliceJSONObjectData(data);
    if (payload == nil) {
        return nil;
    }
    NSError *error = nil;
    id obj = [NSJSONSerialization JSONObjectWithData:payload options:0 error:&error];
    if (error != nil || ![obj isKindOfClass:[NSDictionary class]]) {
        return nil;
    }
    return (NSDictionary *)obj;
}

BOOL GlaukaExtractMetadataFromData(NSData *data,
                                   NSMutableDictionary<NSString *, id> *attributes,
                                   BOOL * _Nullable outSkippedEncrypted) {
    if (outSkippedEncrypted != NULL) {
        *outSkippedEncrypted = NO;
    }
    if (data == nil || attributes == nil) {
        return NO;
    }
    @autoreleasepool {
        NSDictionary *doc = GlaukaParseJSONObject(data);
        if (doc == nil) {
            return NO;
        }
        if (GlaukaIsEncryptedDictionary(doc)) {
            if (outSkippedEncrypted != NULL) {
                *outSkippedEncrypted = YES;
            }
            return YES;
        }

        // Single-level unwrap for GlaukaMapFile-v1 and NeuroMapPortableExchange-v1 wrappers.
        id schema = doc[@"schema"];
        id format = doc[@"format"];
        if ([schema isKindOfClass:[NSString class]] &&
            [(NSString *)schema isEqualToString:@"GlaukaMapFile-v1"]) {
            id innerBytes = doc[@"bytes"];
            if (![innerBytes isKindOfClass:[NSString class]]) {
                return NO;
            }
            NSData *innerData = [(NSString *)innerBytes dataUsingEncoding:NSUTF8StringEncoding];
            NSDictionary *innerDoc = GlaukaParseJSONObject(innerData);
            if (innerDoc == nil) {
                return NO;
            }
            if (GlaukaIsEncryptedDictionary(innerDoc)) {
                if (outSkippedEncrypted != NULL) {
                    *outSkippedEncrypted = YES;
                }
                return YES;
            }
            doc = innerDoc;
        } else if ([format isKindOfClass:[NSString class]] &&
                   [(NSString *)format isEqualToString:@"NeuroMapPortableExchange-v1"]) {
            id innerProject = doc[@"project"];
            if (![innerProject isKindOfClass:[NSDictionary class]]) {
                return NO;
            }
            doc = (NSDictionary *)innerProject;
        }

        NSMutableString *textContent = [NSMutableString string];
        NSMutableArray<NSString *> *keywords = [NSMutableArray array];
        NSMutableSet<NSString *> *seenKeywordsLower = [NSMutableSet set];
        GlaukaExtractState state = { 0u, NO };
        NSString *resolvedTitle = nil;

        id tabsObj = doc[@"tabs"];
        if ([tabsObj isKindOfClass:[NSArray class]]) {
            NSArray *tabs = (NSArray *)tabsObj;
            NSString *activeTabId = [doc[@"activeTabId"] isKindOfClass:[NSString class]]
                ? (NSString *)doc[@"activeTabId"]
                : nil;
            NSString *firstTitle = nil;
            NSString *activeTitle = nil;
            NSUInteger validTabs = 0u;
            NSUInteger limit = MIN(tabs.count, kGlaukaMaxTabs);

            for (NSUInteger i = 0; i < limit; i++) {
                id rawTab = tabs[i];
                if (![rawTab isKindOfClass:[NSDictionary class]]) {
                    continue;
                }
                NSDictionary *tab = (NSDictionary *)rawTab;
                NSDictionary *rootDict = [tab[@"root"] isKindOfClass:[NSDictionary class]]
                    ? (NSDictionary *)tab[@"root"]
                    : nil;
                if (rootDict == nil && ![tab[@"floatingRoots"] isKindOfClass:[NSArray class]]) {
                    continue;
                }
                validTabs++;

                NSString *tabTitleRaw = [tab[@"title"] isKindOfClass:[NSString class]]
                    ? (NSString *)tab[@"title"]
                    : nil;
                NSString *rootTextRaw = (rootDict != nil && [rootDict[@"text"] isKindOfClass:[NSString class]])
                    ? (NSString *)rootDict[@"text"]
                    : nil;
                NSString *candidateTitle = GlaukaSanitizeSingleLine(rootTextRaw, kGlaukaMaxTitleChars);
                if (candidateTitle == nil) {
                    candidateTitle = GlaukaSanitizeSingleLine(tabTitleRaw, kGlaukaMaxTitleChars);
                }
                if (firstTitle == nil && candidateTitle != nil) {
                    firstTitle = candidateTitle;
                }
                if (activeTitle == nil && activeTabId != nil &&
                    [tab[@"id"] isKindOfClass:[NSString class]] &&
                    [(NSString *)tab[@"id"] isEqualToString:activeTabId] &&
                    candidateTitle != nil) {
                    activeTitle = candidateTitle;
                }

                if (tabTitleRaw != nil &&
                    (rootTextRaw == nil || ![tabTitleRaw isEqualToString:rootTextRaw])) {
                    GlaukaAppendText(tabTitleRaw, textContent, &state);
                }
                if (rootDict != nil) {
                    GlaukaExtractTree(rootDict, textContent, keywords, seenKeywordsLower, &state);
                }
                GlaukaExtractScopeExtras(tab, textContent, keywords, seenKeywordsLower, &state);
            }

            if (validTabs == 0u) {
                return NO;
            }
            // Workspace v3 autosave can store studyCards / flashcards at top level.
            GlaukaExtractStudyCards(doc[@"studyCards"], textContent, &state);
            GlaukaExtractStudyCards(doc[@"flashcards"], textContent, &state);
            resolvedTitle = activeTitle != nil ? activeTitle : firstTitle;
        } else {
            NSDictionary *rootDict = nil;
            if ([doc[@"root"] isKindOfClass:[NSDictionary class]]) {
                rootDict = (NSDictionary *)doc[@"root"];
            } else if ([doc[@"text"] isKindOfClass:[NSString class]]) {
                rootDict = doc;
            }
            if (rootDict == nil) {
                return NO;
            }
            resolvedTitle = GlaukaSanitizeSingleLine(rootDict[@"text"], kGlaukaMaxTitleChars);
            if (resolvedTitle == nil) {
                resolvedTitle = GlaukaSanitizeSingleLine(doc[@"title"], kGlaukaMaxTitleChars);
            }
            GlaukaExtractTree(rootDict, textContent, keywords, seenKeywordsLower, &state);
            GlaukaExtractScopeExtras(doc, textContent, keywords, seenKeywordsLower, &state);
        }

        if (resolvedTitle.length > 0) {
            attributes[(__bridge NSString *)kMDItemTitle] = resolvedTitle;
        }
        if (textContent.length > 0) {
            attributes[(__bridge NSString *)kMDItemTextContent] = textContent;
        }
        if (keywords.count > 0) {
            attributes[(__bridge NSString *)kMDItemKeywords] = keywords;
        }
        return YES;
    }
}

Boolean GlaukaExtractMetadataForFile(CFMutableDictionaryRef attributes,
                                     CFStringRef pathToFile) {
    if (attributes == NULL || pathToFile == NULL) {
        return FALSE;
    }
    @autoreleasepool {
        NSString *path = (__bridge NSString *)pathToFile;
        const char *fsPath = path.fileSystemRepresentation;
        if (fsPath == NULL || fsPath[0] == '\0') {
            return FALSE;
        }
        int fd = open(fsPath, O_RDONLY | O_NOFOLLOW);
        if (fd < 0) {
            return FALSE;
        }
        struct stat st;
        if (fstat(fd, &st) != 0 ||
            !S_ISREG(st.st_mode) ||
            st.st_size <= 2 ||
            st.st_size > (off_t)kGlaukaMaxFileBytes) {
            close(fd);
            return FALSE;
        }
        size_t expectedSize = (size_t)st.st_size;
        uint8_t *buf = (uint8_t *)malloc(expectedSize);
        if (buf == NULL) {
            close(fd);
            return FALSE;
        }
        size_t totalRead = 0u;
        while (totalRead < expectedSize) {
            ssize_t n = read(fd, buf + totalRead, expectedSize - totalRead);
            if (n < 0) {
                if (errno == EINTR) {
                    continue;
                }
                free(buf);
                close(fd);
                return FALSE;
            }
            if (n == 0) {
                break;
            }
            totalRead += (size_t)n;
        }
        close(fd);
        if (totalRead <= 2u) {
            free(buf);
            return FALSE;
        }
        NSData *data = [NSData dataWithBytesNoCopy:buf length:totalRead freeWhenDone:YES];
        BOOL ok = GlaukaExtractMetadataFromData(data,
                                                (__bridge NSMutableDictionary<NSString *, id> *)attributes,
                                                NULL);
        return ok ? TRUE : FALSE;
    }
}
