//! Read the current output device only; never capture audio or change routing.
use serde::Serialize;

#[derive(Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioOutputInfo {
    available: bool,
    device_name: Option<String>,
    data_source: Option<String>,
    transport: Option<String>,
}

#[cfg(not(target_os = "macos"))]
pub fn read() -> AudioOutputInfo { AudioOutputInfo::default() }

#[cfg(target_os = "macos")]
pub fn read() -> AudioOutputInfo {
    macos::read()
}

#[cfg(target_os = "macos")]
mod macos {
    use super::AudioOutputInfo;
    use std::{ffi::{c_char, c_void, CStr}, mem::{size_of, MaybeUninit}, ptr};

    #[repr(C)]
    struct Address { selector: u32, scope: u32, element: u32 }
    #[repr(C)]
    struct Translation { input: *mut c_void, input_size: u32, output: *mut c_void, output_size: u32 }
    #[link(name = "CoreAudio", kind = "framework")]
    extern "C" {
        fn AudioObjectGetPropertyData(object: u32, address: *const Address, qualifier_size: u32,
            qualifier: *const c_void, data_size: *mut u32, data: *mut c_void) -> i32;
    }
    #[link(name = "CoreFoundation", kind = "framework")]
    extern "C" {
        fn CFStringGetCString(value: *const c_void, buffer: *mut c_char, capacity: isize, encoding: u32) -> u8;
        fn CFRelease(value: *const c_void);
    }
    const GLOBAL: u32 = u32::from_be_bytes(*b"glob");
    const OUTPUT: u32 = u32::from_be_bytes(*b"outp");
    fn address(selector: &[u8; 4], scope: u32) -> Address {
        Address { selector: u32::from_be_bytes(*selector), scope, element: 0 }
    }
    fn property<T: Copy>(device: u32, selector: &[u8; 4], scope: u32) -> Option<T> {
        let mut value = MaybeUninit::<T>::zeroed();
        let mut bytes = size_of::<T>() as u32;
        // CoreAudio writes exactly the property type requested by these private callers.
        let status = unsafe { AudioObjectGetPropertyData(device, &address(selector, scope), 0,
            ptr::null(), &mut bytes, value.as_mut_ptr().cast()) };
        if status == 0 && bytes == size_of::<T>() as u32 { Some(unsafe { value.assume_init() }) } else { None }
    }
    fn owned_string(value: *const c_void) -> Option<String> {
        if value.is_null() { return None; }
        let mut buffer = [0 as c_char; 1024];
        let copied = unsafe { CFStringGetCString(value, buffer.as_mut_ptr(), buffer.len() as isize, 0x08000100) };
        unsafe { CFRelease(value); }
        if copied == 0 { return None; }
        let text = unsafe { CStr::from_ptr(buffer.as_ptr()) }.to_string_lossy().into_owned();
        if text.is_empty() { None } else { Some(text) }
    }
    pub(super) fn read() -> AudioOutputInfo {
        let Some(device) = property::<u32>(1, b"dOut", GLOBAL).filter(|id| *id != 0) else {
            return AudioOutputInfo::default();
        };
        let device_name = property::<*const c_void>(device, b"lnam", GLOBAL).and_then(owned_string);
        let data_source = property::<u32>(device, b"ssrc", OUTPUT).and_then(|mut source| {
            let mut name: *const c_void = ptr::null();
            let mut translation = Translation {
                input: (&mut source as *mut u32).cast(), input_size: size_of::<u32>() as u32,
                output: (&mut name as *mut *const c_void).cast(), output_size: size_of::<*const c_void>() as u32,
            };
            let mut bytes = size_of::<Translation>() as u32;
            let status = unsafe { AudioObjectGetPropertyData(device, &address(b"lscn", OUTPUT), 0,
                ptr::null(), &mut bytes, (&mut translation as *mut Translation).cast()) };
            if status == 0 { owned_string(name) } else { None }
        });
        let transport = property::<u32>(device, b"tran", GLOBAL)
            .map(|code| String::from_utf8_lossy(&code.to_be_bytes()).into_owned());
        AudioOutputInfo { available: true, device_name, data_source, transport }
    }
}
