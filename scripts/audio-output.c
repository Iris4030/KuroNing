// Read-only Core Audio probe for the localhost preview. No capture or routing changes.
#include <CoreAudio/CoreAudio.h>
#include <CoreFoundation/CoreFoundation.h>
#include <stdio.h>
#include <stdint.h>

static AudioObjectPropertyAddress address(AudioObjectPropertySelector selector, AudioObjectPropertyScope scope) {
    AudioObjectPropertyAddress a = {selector, scope, kAudioObjectPropertyElementMain};
    return a;
}

static void json_string(const char *s) {
    if (!s) { fputs("null", stdout); return; }
    putchar('"');
    for (const unsigned char *p = (const unsigned char *)s; *p; ++p) {
        if (*p == '"' || *p == '\\') { putchar('\\'); putchar(*p); }
        else if (*p < 32) printf("\\u%04x", *p);
        else putchar(*p);
    }
    putchar('"');
}

static int copy_string(CFStringRef value, char *buffer, size_t size) {
    if (!value) return 0;
    int copied = CFStringGetCString(value, buffer, (CFIndex)size, kCFStringEncodingUTF8);
    CFRelease(value);
    return copied;
}

int main(void) {
    AudioDeviceID device = kAudioObjectUnknown;
    UInt32 bytes = sizeof(device);
    AudioObjectPropertyAddress a = address(kAudioHardwarePropertyDefaultOutputDevice, kAudioObjectPropertyScopeGlobal);
    if (AudioObjectGetPropertyData(kAudioObjectSystemObject, &a, 0, NULL, &bytes, &device) != noErr || device == kAudioObjectUnknown) {
        puts("{\"available\":false,\"deviceName\":null,\"dataSource\":null,\"transport\":null}");
        return 0;
    }
    char name[1024] = {0}, source[1024] = {0}, transport[5] = {0};
    CFStringRef name_value = NULL;
    a = address(kAudioObjectPropertyName, kAudioObjectPropertyScopeGlobal);
    bytes = sizeof(name_value);
    if (AudioObjectGetPropertyData(device, &a, 0, NULL, &bytes, &name_value) == noErr) copy_string(name_value, name, sizeof(name));

    UInt32 source_id = 0;
    a = address(kAudioDevicePropertyDataSource, kAudioDevicePropertyScopeOutput);
    bytes = sizeof(source_id);
    if (AudioObjectGetPropertyData(device, &a, 0, NULL, &bytes, &source_id) == noErr) {
        CFStringRef source_value = NULL;
        AudioValueTranslation translation = {&source_id, sizeof(source_id), &source_value, sizeof(source_value)};
        a = address(kAudioDevicePropertyDataSourceNameForIDCFString, kAudioDevicePropertyScopeOutput);
        bytes = sizeof(translation);
        if (AudioObjectGetPropertyData(device, &a, 0, NULL, &bytes, &translation) == noErr) copy_string(source_value, source, sizeof(source));
    }
    UInt32 code = 0;
    a = address(kAudioDevicePropertyTransportType, kAudioObjectPropertyScopeGlobal);
    bytes = sizeof(code);
    if (AudioObjectGetPropertyData(device, &a, 0, NULL, &bytes, &code) == noErr) {
        for (int i = 0; i < 4; i++) transport[i] = (char)((code >> (24 - i * 8)) & 255);
    }
    fputs("{\"available\":true,\"deviceName\":", stdout); json_string(name[0] ? name : NULL);
    fputs(",\"dataSource\":", stdout); json_string(source[0] ? source : NULL);
    fputs(",\"transport\":", stdout); json_string(transport[0] ? transport : NULL);
    puts("}");
    return 0;
}
