#include <CoreFoundation/CoreFoundation.h>
#include <IOKit/IOKitLib.h>
#include <stdint.h>

static uint64_t number_value(CFTypeRef value) {
    if (value == NULL || CFGetTypeID(value) != CFNumberGetTypeID()) {
        return 0;
    }

    int64_t number = 0;
    if (!CFNumberGetValue((CFNumberRef)value, kCFNumberSInt64Type, &number) || number < 0) {
        return 0;
    }
    return (uint64_t)number;
}

uint32_t kurocat_mapped_modifier_usage(uint32_t service, uint32_t usage) {
    if (service == 0) {
        return usage;
    }

    CFTypeRef property = IORegistryEntryCreateCFProperty(
        (io_registry_entry_t)service,
        CFSTR("HIDKeyboardModifierMappingPairs"),
        kCFAllocatorDefault,
        0);
    if (property == NULL) {
        return usage;
    }

    uint32_t mapped_usage = usage;
    if (CFGetTypeID(property) == CFArrayGetTypeID()) {
        CFArrayRef pairs = (CFArrayRef)property;
        for (CFIndex index = 0; index < CFArrayGetCount(pairs); index++) {
            CFTypeRef item = CFArrayGetValueAtIndex(pairs, index);
            if (item == NULL || CFGetTypeID(item) != CFDictionaryGetTypeID()) {
                continue;
            }

            CFDictionaryRef pair = (CFDictionaryRef)item;
            uint64_t source = number_value(CFDictionaryGetValue(
                pair, CFSTR("HIDKeyboardModifierMappingSrc")));
            uint64_t destination = number_value(CFDictionaryGetValue(
                pair, CFSTR("HIDKeyboardModifierMappingDst")));

            // System modifier mappings encode the keyboard page in the upper 32 bits and
            // the HID usage in the lower 32 bits (for example 0x7000000e2 = Left Option).
            if ((source >> 32) == 0x7 && (uint32_t)source == usage && (destination >> 32) == 0x7) {
                mapped_usage = (uint32_t)destination;
                break;
            }
        }
    }

    CFRelease(property);
    return mapped_usage;
}
