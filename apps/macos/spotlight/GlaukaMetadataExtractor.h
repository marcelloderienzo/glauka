#ifndef GLAUKA_METADATA_EXTRACTOR_H
#define GLAUKA_METADATA_EXTRACTOR_H

#include <CoreFoundation/CoreFoundation.h>

#ifdef __cplusplus
extern "C" {
#endif

Boolean GlaukaExtractMetadataForFile(CFMutableDictionaryRef _Nullable attributes,
                                     CFStringRef _Nullable pathToFile);

#ifdef __OBJC__
#import <Foundation/Foundation.h>

BOOL GlaukaExtractMetadataFromData(NSData * _Nonnull data,
                                   NSMutableDictionary<NSString *, id> * _Nonnull attributes,
                                   BOOL * _Nullable outSkippedEncrypted);
#endif

#ifdef __cplusplus
}
#endif

#endif /* GLAUKA_METADATA_EXTRACTOR_H */
