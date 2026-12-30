#import <CoreServices/CoreServices.h>
#import <Foundation/Foundation.h>
#import <stdio.h>
#import <stdlib.h>

#import "GlaukaMetadataExtractor.h"

static void GlaukaAssert(BOOL condition, const char *message, int line) {
    if (!condition) {
        fprintf(stderr, "FAIL [line %d]: %s\n", line, message);
        exit(1);
    }
}

#define EXPECT(cond, msg) GlaukaAssert((cond), (msg), __LINE__)

static NSData *GlaukaJSONData(id obj) {
    NSError *error = nil;
    NSData *data = [NSJSONSerialization dataWithJSONObject:obj options:0 error:&error];
    EXPECT(error == nil && data != nil, "Failed to serialize test JSON fixture");
    return data;
}

static NSString *GlaukaTitle(NSDictionary *attrs) {
    return attrs[(__bridge NSString *)kMDItemTitle];
}

static NSString *GlaukaText(NSDictionary *attrs) {
    return attrs[(__bridge NSString *)kMDItemTextContent];
}

static NSArray<NSString *> *GlaukaKeywords(NSDictionary *attrs) {
    return attrs[(__bridge NSString *)kMDItemKeywords];
}

static void TestSingleTabV6(void) {
    NSDictionary *doc = @{
        @"schema": @"NeuroMapArchitect-SingleTab-v6",
        @"thresholdY": @500,
        @"balanceBias": @50,
        @"activeThemeId": @"prisma-secret-key",
        @"root": @{
            @"id": @"root_xyz_001",
            @"text": @"Neuroanatomia\nClinica",
            @"manualOffset": @{ @"dx": @1234, @"dy": @5678 },
            @"color": @"#4f46e5",
            @"children": @[
                @{ @"id": @"n1", @"text": @"Primo Ramo", @"children": @[
                    @{ @"id": @"n1a", @"text": @"Foglia Uno", @"children": @[] }
                ] },
                @{ @"id": @"n2", @"text": @"Secondo Ramo", @"children": @[] }
            ]
        }
    };
    NSMutableDictionary *attrs = [NSMutableDictionary dictionary];
    BOOL skipped = YES;
    EXPECT(GlaukaExtractMetadataFromData(GlaukaJSONData(doc), attrs, &skipped), "SingleTab-v6 should parse");
    EXPECT(!skipped, "SingleTab-v6 must not be marked encrypted");
    EXPECT([GlaukaTitle(attrs) isEqualToString:@"Neuroanatomia Clinica"], "Title should collapse newline");
    NSString *text = GlaukaText(attrs);
    NSRange r0 = [text rangeOfString:@"Neuroanatomia"];
    NSRange r1 = [text rangeOfString:@"Primo Ramo"];
    NSRange r2 = [text rangeOfString:@"Foglia Uno"];
    NSRange r3 = [text rangeOfString:@"Secondo Ramo"];
    EXPECT(r0.location != NSNotFound && r1.location != NSNotFound &&
           r2.location != NSNotFound && r3.location != NSNotFound, "All node texts missing");
    EXPECT(r0.location < r1.location && r1.location < r2.location && r2.location < r3.location,
           "Nodes must appear in preorder");
    EXPECT([text rangeOfString:@"prisma-secret-key"].location == NSNotFound, "Theme key leaked");
    EXPECT([text rangeOfString:@"#4f46e5"].location == NSNotFound, "Color hex leaked");
    EXPECT([text rangeOfString:@"1234"].location == NSNotFound, "Coordinate dx leaked");
    EXPECT([text rangeOfString:@"root_xyz_001"].location == NSNotFound, "Node id leaked");
    EXPECT(GlaukaKeywords(attrs) == nil, "Empty keywords must be omitted");
}

static void TestWorkspaceBatchMultiTab(void) {
    NSDictionary *doc = @{
        @"schema": @"NeuroMapArchitect-WorkspaceBatch-v6",
        @"activeTabId": @"tab-2",
        @"tabs": @[
            @{
                @"id": @"tab-1",
                @"title": @"Titolo Scheda Alpha",
                @"root": @{
                    @"id": @"r1",
                    @"text": @"Mappa Alpha",
                    @"knowledge": @{ @"tags": @[@"Cardiologia", @"Esame"] },
                    @"children": @[]
                }
            },
            @{
                @"id": @"tab-2",
                @"title": @"Mappa Beta",
                @"root": @{
                    @"id": @"r2",
                    @"text": @"Mappa Beta",
                    @"knowledge": @{ @"tags": @[@"esame", @"Neurologia"] },
                    @"children": @[
                        @{ @"id": @"b1", @"text": @"Sinapsi", @"children": @[] }
                    ]
                }
            }
        ]
    };
    NSMutableDictionary *attrs = [NSMutableDictionary dictionary];
    BOOL skipped = NO;
    EXPECT(GlaukaExtractMetadataFromData(GlaukaJSONData(doc), attrs, &skipped), "WorkspaceBatch-v6 should parse");
    EXPECT(!skipped, "WorkspaceBatch-v6 must not be marked encrypted");
    EXPECT([GlaukaTitle(attrs) isEqualToString:@"Mappa Beta"], "activeTabId should select title");
    NSString *text = GlaukaText(attrs);
    EXPECT([text containsString:@"Titolo Scheda Alpha"], "Tab 1 title missing");
    EXPECT([text containsString:@"Mappa Alpha"], "Tab 1 root missing");
    EXPECT([text containsString:@"Mappa Beta"], "Tab 2 root missing");
    EXPECT([text containsString:@"Sinapsi"], "Tab 2 child missing");
    NSArray<NSString *> *kw = GlaukaKeywords(attrs);
    NSArray<NSString *> *expectedKw = @[@"Cardiologia", @"Esame", @"Neurologia"];
    EXPECT([kw isEqualToArray:expectedKw], "Keywords must aggregate and dedupe case-insensitively");
}

static void TestFloatingTopicsAndSummary(void) {
    NSDictionary *doc = @{
        @"schema": @"NeuroMapArchitect-SingleTab-v6",
        @"root": @{
            @"id": @"r",
            @"text": @"Radice",
            @"children": @[
                @{ @"id": @"f1", @"text": @"Nota Flottante", @"isFloating": @YES,
                   @"floatingPosition": @{ @"x": @420, @"y": @-310 }, @"children": @[
                       @{ @"id": @"fc1", @"text": @"Figlio Flottante", @"children": @[] }
                   ] },
                @{ @"id": @"s1", @"text": @"Riepilogo Sezione", @"isSummary": @YES, @"children": @[] }
            ]
        },
        @"floatingRoots": @[
            @{ @"id": @"fr1", @"text": @"Fallback Floating Root", @"children": @[] }
        ]
    };
    NSMutableDictionary *attrs = [NSMutableDictionary dictionary];
    EXPECT(GlaukaExtractMetadataFromData(GlaukaJSONData(doc), attrs, NULL), "Floating doc should parse");
    NSString *text = GlaukaText(attrs);
    EXPECT([text containsString:@"Nota Flottante"], "isFloating node missing");
    EXPECT([text containsString:@"Figlio Flottante"], "isFloating child missing");
    EXPECT([text containsString:@"Riepilogo Sezione"], "isSummary node missing");
    EXPECT([text containsString:@"Fallback Floating Root"], "floatingRoots fallback missing");
    EXPECT([text rangeOfString:@"-310"].location == NSNotFound, "floatingPosition leaked");
}

static void TestRichMetadataFields(void) {
    NSDictionary *doc = @{
        @"schema": @"NeuroMapArchitect-SingleTab-v6",
        @"root": @{
            @"id": @"r",
            @"text": @"Studio Clinico",
            @"notes": @"Appunto principale\nSeconda riga nota",
            @"boundary": @{ @"enabled": @YES, @"title": @"Confine Attivo", @"color": @"#a855f7" },
            @"knowledge": @{
                @"tags": @[@"Clinica", @"clinica", @"Urgenza"],
                @"dailyKey": @"2026-12-22",
                @"fields": @{
                    @"materia": @{ @"type": @"text", @"value": @"Fisiologia Renale" },
                    @"peso": @{ @"type": @"number", @"value": @999888 }
                }
            },
            @"sourceRefs": @[
                @{ @"id": @"src_12345678", @"kind": @"pdf", @"title": @"Harrison Cap 12",
                   @"quote": @"La filtrazione glomerulare regola il bilancio" }
            ],
            @"children": @[
                @{ @"id": @"c1", @"text": @"Sotto-nodo", @"note": @"Fallback nota singolare",
                   @"tags": @[@"FallbackTag", @"URGENZA"],
                   @"boundary": @{ @"enabled": @NO, @"title": @"Confine Disattivato" },
                   @"children": @[] }
            ]
        },
        @"relationships": @[
            @{ @"id": @"rel1", @"fromId": @"r", @"toId": @"c1", @"label": @"Causa Effetto" }
        ],
        @"studyCards": @[
            @{ @"id": @"card1", @"question": @"Cos'è la VFG?", @"answer": @"Velocità di filtrazione glomerulare" }
        ],
        @"images": @[
            @{ @"id": @"img1", @"src": @"data:image/png;base64,AAAA",
               @"caption": @"Schema del nefrone",
               @"studyHotspots": @[
                   @{ @"x": @0.25, @"y": @0.75, @"nodeId": @"c1", @"label": @"Capsula di Bowman" }
               ] }
        ]
    };
    NSMutableDictionary *attrs = [NSMutableDictionary dictionary];
    EXPECT(GlaukaExtractMetadataFromData(GlaukaJSONData(doc), attrs, NULL), "Rich metadata doc should parse");
    NSString *text = GlaukaText(attrs);
    EXPECT([text containsString:@"Appunto principale"], "notes missing");
    EXPECT([text containsString:@"Seconda riga nota"], "notes second line missing");
    EXPECT([text containsString:@"Fallback nota singolare"], "note fallback missing");
    EXPECT([text containsString:@"Confine Attivo"], "enabled boundary title missing");
    EXPECT([text rangeOfString:@"Confine Disattivato"].location == NSNotFound, "disabled boundary title leaked");
    EXPECT([text containsString:@"Fisiologia Renale"], "knowledge text field missing");
    EXPECT([text rangeOfString:@"999888"].location == NSNotFound, "numeric field should not be indexed as text");
    EXPECT([text containsString:@"2026-12-22"], "dailyKey missing");
    EXPECT([text containsString:@"Harrison Cap 12"], "sourceRefs title missing");
    EXPECT([text containsString:@"La filtrazione glomerulare regola il bilancio"], "sourceRefs quote missing");
    EXPECT([text containsString:@"Causa Effetto"], "relationship label missing");
    EXPECT([text containsString:@"Cos'è la VFG?"], "studyCard question missing");
    EXPECT([text containsString:@"Velocità di filtrazione glomerulare"], "studyCard answer missing");
    EXPECT([text containsString:@"Schema del nefrone"], "image caption missing");
    EXPECT([text containsString:@"Capsula di Bowman"], "image hotspot label missing");
    NSArray<NSString *> *expectedKw = @[@"Clinica", @"Urgenza", @"FallbackTag"];
    EXPECT([GlaukaKeywords(attrs) isEqualToArray:expectedKw], "Keywords dedup/order mismatch");
}

static void TestTenThousandNodesAndDeepRejection(void) {
    // Build 10,000 nodes: 1 root + 99 branches of 100 chained nodes + 1 branch of 99 chained nodes.
    // Max nesting depth stays at 100 (within NSJSONSerialization limits and Glauka's own cap).
    NSMutableArray *topChildren = [NSMutableArray arrayWithCapacity:100];
    NSUInteger counter = 1;
    for (NSUInteger b = 0; b < 100; b++) {
        NSUInteger chainLen = (b < 99) ? 100 : 99;
        NSDictionary *curr = nil;
        NSUInteger startId = counter;
        NSUInteger endId = counter + chainLen - 1;
        for (NSUInteger k = endId; k >= startId; k--) {
            NSString *label = [NSString stringWithFormat:@"N%lu", (unsigned long)k];
            NSArray *kids = curr != nil ? @[curr] : @[];
            curr = @{ @"text": label, @"children": kids };
            if (k == 0) {
                break;
            }
        }
        counter += chainLen;
        [topChildren addObject:curr];
    }
    EXPECT(counter == 10000, "Fixture must contain exactly 10,000 nodes");
    NSDictionary *doc = @{
        @"schema": @"NeuroMapArchitect-SingleTab-v6",
        @"root": @{ @"text": @"Radice10k", @"children": topChildren }
    };
    NSMutableDictionary *attrs = [NSMutableDictionary dictionary];
    EXPECT(GlaukaExtractMetadataFromData(GlaukaJSONData(doc), attrs, NULL), "10k-node map should parse");
    NSString *text = GlaukaText(attrs);
    EXPECT([GlaukaTitle(attrs) isEqualToString:@"Radice10k"], "10k title mismatch");
    EXPECT([text containsString:@"N1"], "First node missing");
    EXPECT([text containsString:@"N5000"], "Middle node missing");
    EXPECT([text containsString:@"N9999"], "Last node missing");

    // >600 nested JSON levels must be cleanly rejected with NO (no stack overflow/crash).
    NSMutableString *deep = [NSMutableString stringWithString:@"{\"schema\":\"NeuroMapArchitect-SingleTab-v6\",\"root\":"];
    for (int i = 0; i < 650; i++) {
        [deep appendString:@"{\"text\":\"d\",\"children\":["];
    }
    [deep appendString:@"{\"text\":\"leaf\",\"children\":[]}"];
    for (int i = 0; i < 650; i++) {
        [deep appendString:@"]}"];
    }
    [deep appendString:@"}"];
    NSMutableDictionary *deepAttrs = [NSMutableDictionary dictionary];
    BOOL deepSkipped = YES;
    NSData *deepData = [deep dataUsingEncoding:NSUTF8StringEncoding];
    EXPECT(!GlaukaExtractMetadataFromData(deepData, deepAttrs, &deepSkipped), "Over-deep JSON must return NO");
    EXPECT(!deepSkipped, "Over-deep JSON must not be flagged encrypted");
    EXPECT(deepAttrs.count == 0, "Over-deep JSON must leave attributes empty");
}

static void TestEncryptedFileSkipped(void) {
    NSDictionary *enc = @{
        @"schema": @"GlaukaEncryptedFile-v1",
        @"v": @1,
        @"salt": @"c2FsdF9zZWNyZXRfMTIzNDU2Nzg=",
        @"iv": @"aXZfc2VjcmV0XzEyMzQ1Ng==",
        @"data": @"ZW5jcnlwdGVkX3BheWxvYWRfYmFzZTY0X2RhdGE="
    };
    NSData *encData = GlaukaJSONData(enc);
    NSMutableDictionary *attrs = [NSMutableDictionary dictionary];
    BOOL skipped = NO;
    EXPECT(GlaukaExtractMetadataFromData(encData, attrs, &skipped), "Encrypted file must return YES");
    EXPECT(skipped, "Encrypted file must set outSkippedEncrypted = YES");
    EXPECT(attrs.count == 0, "Encrypted file must produce zero attributes");

    // Also verify end-to-end file path entry point.
    NSString *tmpPath = [NSTemporaryDirectory() stringByAppendingPathComponent:
                         [NSString stringWithFormat:@"glauka-enc-%@.glk", [[NSUUID UUID] UUIDString]]];
    EXPECT([encData writeToFile:tmpPath atomically:YES], "Failed to write temp encrypted file");
    CFMutableDictionaryRef cfAttrs = CFDictionaryCreateMutable(kCFAllocatorDefault, 0,
                                                               &kCFTypeDictionaryKeyCallBacks,
                                                               &kCFTypeDictionaryValueCallBacks);
    Boolean ok = GlaukaExtractMetadataForFile(cfAttrs, (__bridge CFStringRef)tmpPath);
    [[NSFileManager defaultManager] removeItemAtPath:tmpPath error:nil];
    EXPECT(ok == TRUE, "GlaukaExtractMetadataForFile must return TRUE for encrypted .glk");
    EXPECT(CFDictionaryGetCount(cfAttrs) == 0, "Encrypted .glk file must yield empty CF dictionary");
    CFRelease(cfAttrs);
}

static void TestMalformedAndBinaryRejected(void) {
    NSArray<NSData *> *badInputs = @[
        [NSData data],
        [@"{\"schema\":\"NeuroMapArchitect-SingleTab-v6\",\"root\":" dataUsingEncoding:NSUTF8StringEncoding],
        [NSData dataWithBytes:"PK\x03\x04\x14\x00\x00\x00\x08\x00" length:10],
        [@"[]" dataUsingEncoding:NSUTF8StringEncoding],
        [@"\"just a string\"" dataUsingEncoding:NSUTF8StringEncoding]
    ];
    for (NSData *bad in badInputs) {
        NSMutableDictionary *attrs = [NSMutableDictionary dictionary];
        BOOL skipped = YES;
        EXPECT(!GlaukaExtractMetadataFromData(bad, attrs, &skipped), "Invalid input must return NO");
        EXPECT(!skipped, "Invalid input must not be flagged encrypted");
        EXPECT(attrs.count == 0, "Invalid input must leave attributes empty");
    }
}

static void TestZeroBase64AndSVGLeak(void) {
    NSMutableString *hugeB64 = [NSMutableString stringWithCapacity:2 * 1024 * 1024];
    for (int i = 0; i < 65536; i++) {
        [hugeB64 appendString:@"iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB"];
    }
    NSString *srcUri = [@"data:image/png;base64," stringByAppendingString:hugeB64];
    NSString *svgPayload = @"<svg xmlns=\"http://www.w3.org/2000/svg\"><path d=\"SECRET_SVG_TOKEN\"/></svg>";
    NSString *noteWithLeak = [@"Nota pulita prima\ndata:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD\nNota pulita dopo\n"
                              stringByAppendingString:svgPayload];
    NSDictionary *doc = @{
        @"schema": @"NeuroMapArchitect-SingleTab-v6",
        @"root": @{
            @"text": @"Test Anti Leak",
            @"notes": noteWithLeak,
            @"illustration": @{ @"type": @"iconify", @"svg": svgPayload },
            @"children": @[]
        },
        @"images": @[
            @{ @"id": @"i1", @"src": srcUri, @"caption": @"Immagine Sicura" }
        ]
    };
    NSMutableDictionary *attrs = [NSMutableDictionary dictionary];
    EXPECT(GlaukaExtractMetadataFromData(GlaukaJSONData(doc), attrs, NULL), "Anti-leak doc should parse");
    NSString *text = GlaukaText(attrs);
    EXPECT([text containsString:@"Nota pulita prima"], "Clean note line before leak missing");
    EXPECT([text containsString:@"Nota pulita dopo"], "Clean note line after leak missing");
    EXPECT([text containsString:@"Immagine Sicura"], "Clean image caption missing");
    EXPECT([text rangeOfString:@"data:image" options:NSCaseInsensitiveSearch].location == NSNotFound, "data:image leaked");
    EXPECT([text rangeOfString:@"base64" options:NSCaseInsensitiveSearch].location == NSNotFound, "base64 leaked");
    EXPECT([text rangeOfString:@"<svg" options:NSCaseInsensitiveSearch].location == NSNotFound, "<svg leaked");
    EXPECT([text rangeOfString:@"SECRET_SVG_TOKEN"].location == NSNotFound, "SVG payload leaked");
    EXPECT([text rangeOfString:@"iVBORw0KGgo"].location == NSNotFound, "PNG base64 payload leaked");
}

static void TestWrappersUnwrap(void) {
    NSDictionary *innerMap = @{
        @"schema": @"NeuroMapArchitect-SingleTab-v6",
        @"root": @{
            @"id": @"r_wrap",
            @"text": @"Mappa Impacchettata",
            @"notes": @"Contenuto dentro wrapper",
            @"knowledge": @{ @"tags": @[@"WrapperTag"] },
            @"children": @[]
        }
    };
    NSString *innerJSON = [[NSString alloc] initWithData:GlaukaJSONData(innerMap)
                                                encoding:NSUTF8StringEncoding];
    NSDictionary *handoff = @{
        @"schema": @"GlaukaMapFile-v1",
        @"manifest": @{ @"revision": @1 },
        @"bytes": innerJSON
    };
    NSMutableDictionary *hAttrs = [NSMutableDictionary dictionary];
    EXPECT(GlaukaExtractMetadataFromData(GlaukaJSONData(handoff), hAttrs, NULL), "GlaukaMapFile-v1 should unwrap");
    EXPECT([GlaukaTitle(hAttrs) isEqualToString:@"Mappa Impacchettata"], "Handoff title mismatch");
    EXPECT([GlaukaText(hAttrs) containsString:@"Contenuto dentro wrapper"], "Handoff notes missing");
    EXPECT([GlaukaKeywords(hAttrs) isEqualToArray:@[@"WrapperTag"]], "Handoff tag missing");

    NSDictionary *exchange = @{
        @"format": @"NeuroMapPortableExchange-v1",
        @"manifest": @{ @"nodes": @1 },
        @"project": innerMap
    };
    NSMutableDictionary *eAttrs = [NSMutableDictionary dictionary];
    EXPECT(GlaukaExtractMetadataFromData(GlaukaJSONData(exchange), eAttrs, NULL), "PortableExchange-v1 should unwrap");
    EXPECT([GlaukaTitle(eAttrs) isEqualToString:@"Mappa Impacchettata"], "PortableExchange title mismatch");
    EXPECT([GlaukaText(eAttrs) containsString:@"Contenuto dentro wrapper"], "PortableExchange notes missing");
}

int main(void) {
    @autoreleasepool {
        TestSingleTabV6();
        TestWorkspaceBatchMultiTab();
        TestFloatingTopicsAndSummary();
        TestRichMetadataFields();
        TestTenThousandNodesAndDeepRejection();
        TestEncryptedFileSkipped();
        TestMalformedAndBinaryRejected();
        TestZeroBase64AndSVGLeak();
        TestWrappersUnwrap();
        printf("Native Spotlight importer tests: all 9 suites passed\n");
    }
    return 0;
}
