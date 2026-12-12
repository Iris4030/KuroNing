//! One policy for every path that changes the macOS pet window's level.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PetWindowLayer {
    Normal,
    Floating,
    Status,
}

pub fn has_side_peek(edge: &str, preview: &str) -> bool {
    matches!(edge, "left" | "right") || matches!(preview, "left" | "right")
}

pub fn pet_window_layer(
    always_on_top: bool,
    menu_active: bool,
    side_peek: bool,
    yielded_to_remote_desktop: bool,
) -> PetWindowLayer {
    if yielded_to_remote_desktop {
        PetWindowLayer::Normal
    } else if menu_active || (always_on_top && side_peek) {
        // Floating palettes stay above ordinary apps and below the system Dock.
        PetWindowLayer::Floating
    } else if always_on_top {
        PetWindowLayer::Status
    } else {
        PetWindowLayer::Normal
    }
}
