#include <CoreFoundation/CoreFoundation.h>
#include <CoreFoundation/CFPlugInCOM.h>
#include <CoreServices/CoreServices.h>
#include <stdlib.h>

#include "GlaukaMetadataExtractor.h"

/* Dedicated stable RFC 4122 v4 factory UUID for GlaukaSpotlight.mdimporter:
 * D3A7F1C2-8B4E-4F91-A62D-7C9E1B504A3F
 * Must match CFPlugInFactories / CFPlugInTypes in apps/macos/spotlight/Info.plist.
 */
#define GLAUKA_PLUGIN_UUID_BYTES \
    0xD3, 0xA7, 0xF1, 0xC2, 0x8B, 0x4E, 0x4F, 0x91, \
    0xA6, 0x2D, 0x7C, 0x9E, 0x1B, 0x50, 0x4A, 0x3F

typedef struct {
    MDImporterInterfaceStruct *conduitInterface;
    CFUUIDRef factoryID;
    UInt32 refCount;
} GlaukaMDImporterType;

static Boolean GlaukaGetMetadataForFile(void *thisInterface,
                                        CFMutableDictionaryRef attributes,
                                        CFStringRef contentTypeUTI,
                                        CFStringRef pathToFile) {
    (void)thisInterface;
    (void)contentTypeUTI;
    return GlaukaExtractMetadataForFile(attributes, pathToFile);
}

static HRESULT GlaukaQueryInterface(void *thisInstance,
                                    REFIID iid,
                                    LPVOID *ppv) {
    if (ppv == NULL) {
        return E_POINTER;
    }
    CFUUIDRef interfaceID = CFUUIDCreateFromUUIDBytes(kCFAllocatorDefault, iid);
    if (interfaceID != NULL &&
        (CFEqual(interfaceID, kMDImporterInterfaceID) ||
         CFEqual(interfaceID, IUnknownUUID))) {
        ((GlaukaMDImporterType *)thisInstance)->conduitInterface->AddRef(thisInstance);
        *ppv = thisInstance;
        CFRelease(interfaceID);
        return S_OK;
    }
    if (interfaceID != NULL) {
        CFRelease(interfaceID);
    }
    *ppv = NULL;
    return E_NOINTERFACE;
}

static ULONG GlaukaAddRef(void *thisInstance) {
    GlaukaMDImporterType *instance = (GlaukaMDImporterType *)thisInstance;
    instance->refCount += 1;
    return instance->refCount;
}

static ULONG GlaukaRelease(void *thisInstance) {
    GlaukaMDImporterType *instance = (GlaukaMDImporterType *)thisInstance;
    instance->refCount -= 1;
    if (instance->refCount == 0) {
        CFUUIDRef factoryID = instance->factoryID;
        free(instance);
        if (factoryID != NULL) {
            CFPlugInRemoveInstanceForFactory(factoryID);
            CFRelease(factoryID);
        }
        return 0;
    }
    return instance->refCount;
}

static MDImporterInterfaceStruct gGlaukaImporterInterface = {
    NULL,
    GlaukaQueryInterface,
    GlaukaAddRef,
    GlaukaRelease,
    GlaukaGetMetadataForFile
};

static GlaukaMDImporterType *GlaukaAllocImporter(CFUUIDRef inFactoryID) {
    GlaukaMDImporterType *instance = (GlaukaMDImporterType *)malloc(sizeof(GlaukaMDImporterType));
    if (instance == NULL) {
        return NULL;
    }
    instance->conduitInterface = &gGlaukaImporterInterface;
    instance->factoryID = (CFUUIDRef)CFRetain(inFactoryID);
    CFPlugInAddInstanceForFactory(inFactoryID);
    instance->refCount = 1;
    return instance;
}

__attribute__((visibility("default")))
void *MetadataImporterPluginFactory(CFAllocatorRef allocator, CFUUIDRef typeID) {
    (void)allocator;
    if (typeID != NULL && CFEqual(typeID, kMDImporterTypeID)) {
        CFUUIDRef uuid = CFUUIDGetConstantUUIDWithBytes(kCFAllocatorDefault,
                                                        GLAUKA_PLUGIN_UUID_BYTES);
        return GlaukaAllocImporter(uuid);
    }
    return NULL;
}
