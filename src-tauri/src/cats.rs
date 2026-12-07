use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CatSpot {
    /// "head" | "body" | "leftArm" | "rightArm"
    pub part: String,
    /// Normalized offset (-1..1 for head/body; 0..1 along arm from shoulder to paw)
    pub x: f64,
    /// Normalized vertical offset (-1..1 for head/body; lateral px for arm)
    pub y: f64,
    pub rx: f64,
    pub ry: f64,
    #[serde(default)]
    pub rotation: f64,
    pub color: String,
    #[serde(default = "default_opacity")]
    pub opacity: f64,
}

fn default_opacity() -> f64 {
    0.85
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CatSkinConfig {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub emoji: Option<String>,
    #[serde(default)]
    pub builtin: bool,

    // Core fur & outline
    pub fur_color: String,
    #[serde(default)]
    pub fur_secondary_color: Option<String>,
    #[serde(default)]
    pub outline_color: Option<String>,
    #[serde(default)]
    pub leg_line_color: Option<String>,

    // Pattern preset: "solid" | "bicolor" | "tuxedo" | "tabby" | "calico" | "siamese"
    #[serde(default)]
    pub pattern: Option<String>,
    #[serde(default)]
    pub mask_color: Option<String>,
    #[serde(default)]
    pub forehead_bridge_color: Option<String>,
    #[serde(default)]
    pub flank_color: Option<String>,
    #[serde(default)]
    pub belly_bib_color: Option<String>,
    #[serde(default)]
    pub stripe_color: Option<String>,
    #[serde(default)]
    pub calico_patch_color: Option<String>,

    // Ears
    #[serde(default)]
    pub ear_outer_color: Option<String>,
    #[serde(default)]
    pub ear_tip_color: Option<String>,
    #[serde(default)]
    pub ear_inner_color: Option<String>,
    #[serde(default)]
    pub ear_tuft_color: Option<String>,

    // Tail
    #[serde(default)]
    pub tail_color: Option<String>,
    #[serde(default)]
    pub tail_tip_color: Option<String>,
    #[serde(default)]
    pub tail_fluffy: Option<bool>,
    #[serde(default)]
    pub tail_stripes: Option<bool>,

    // Eyes & face
    #[serde(default = "default_eye_top")]
    pub eye_color_top: String,
    #[serde(default)]
    pub eye_color_bottom: Option<String>,
    #[serde(default)]
    pub pupil_color: Option<String>,
    #[serde(default)]
    pub eye_catchlight: Option<bool>,
    #[serde(default)]
    pub eye_rim_color: Option<String>,
    #[serde(default)]
    pub squint_color: Option<String>,
    #[serde(default)]
    pub squint_glow_color: Option<String>,
    #[serde(default)]
    pub nose_color: Option<String>,
    #[serde(default)]
    pub mouth_color: Option<String>,
    #[serde(default)]
    pub blush_color: Option<String>,
    #[serde(default)]
    pub whisker_color: Option<String>,

    // Arms & paws
    #[serde(default)]
    pub arm_color: Option<String>,
    #[serde(default)]
    pub paw_color: Option<String>,
    #[serde(default)]
    pub paw_outline_color: Option<String>,
    #[serde(default)]
    pub arm_crease_color: Option<String>,

    // Keyboard & mouse accent theme
    #[serde(default)]
    pub accent_color: Option<String>,
    #[serde(default)]
    pub accent_side_color: Option<String>,

    // Optional contour & full facial sculpting overrides (v5.1.3+; omit to keep classic round cat!)
    // faceShape: "round" | "square" | "wide" | "fox" | "oval"
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub face_shape: Option<String>,
    // Horizontal head width multiplier (0.78..=1.32, default 1.0)
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub head_width: Option<f64>,
    // Cheek/jawline squareness (0.0..=1.0; e.g. 0.85-0.95 for Tibetan fox square face)
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub jaw_squareness: Option<f64>,
    // earShape: "cat" | "round" | "tall" | "small" | "wide" | "folded" | "floppy"
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ear_shape: Option<String>,
    // Ear size scale multiplier (0.55..=1.55, default 1.0)
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ear_scale: Option<f64>,
    // Horizontal ear spread multiplier (0.70..=1.35, default 1.0)
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ear_spacing: Option<f64>,
    // Extra outward ear tilt in radians (-0.45..=0.65, default 0.0)
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ear_tilt: Option<f64>,
    // Resting upper-eyelid droop / half-lidded cool gaze (0.0..=0.75; e.g. 0.45 for Tibetan fox)
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub eye_squint: Option<f64>,
    // Overall eye size multiplier (0.55..=1.45, default 1.0)
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub eye_scale: Option<f64>,
    // Eye height/width aspect ratio (0.60..=1.40; <1 narrow almond, >1 tall round)
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub eye_aspect: Option<f64>,
    // Horizontal eye spacing multiplier (0.72..=1.35, default 1.0)
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub eye_spacing: Option<f64>,
    // Vertical eye placement offset (-1.0 higher .. +1.0 lower, default 0.0)
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub eye_offset_y: Option<f64>,
    // Outer eye corner slant in radians (-0.50 droopy puppy .. +0.50 upturned fox, default 0.0)
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub eye_tilt: Option<f64>,
    // pupilShape: "oval" | "round" | "slit" | "dot" | "star"
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pupil_shape: Option<String>,
    // Pupil size multiplier (0.40..=1.45, default 1.0)
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pupil_scale: Option<f64>,
    // Heterochromia: optional viewer-right eye iris gradient override
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub right_eye_color_top: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub right_eye_color_bottom: Option<String>,
    // noseShape: "cat" | "round" | "wide" | "small" | "none"
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub nose_shape: Option<String>,
    // Nose size multiplier (0.50..=1.80, default 1.0)
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub nose_scale: Option<f64>,
    // Vertical nose offset (-1.0 higher .. +1.0 lower, default 0.0)
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub nose_offset_y: Option<f64>,
    // mouthShape: "w" | "smile" | "flat" | "open" | "blep" | "none"
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub mouth_shape: Option<String>,
    // Mouth width/size multiplier (0.55..=1.70, default 1.0)
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub mouth_scale: Option<f64>,
    // Vertical mouth offset (-1.0 higher .. +1.0 lower, default 0.0)
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub mouth_offset_y: Option<f64>,
    // Whisker length multiplier (0.0 hides whiskers .. 1.60 long whiskers, default 1.0)
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub whisker_length: Option<f64>,
    // eyebrowStyle: "none" | "soft" | "thick" | "angry" | "worried"
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub eyebrow_style: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub eyebrow_color: Option<String>,
    // Permanent soft rosy cheeks even when not being petted
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub blush_always: Option<bool>,
    // Blush size multiplier (0.50..=1.60, default 1.0)
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub blush_scale: Option<f64>,
    // Torso chubbiness multiplier (0.80..=1.25, default 1.0)
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub body_chubbiness: Option<f64>,

    // Unique pet birthmarks / patches
    #[serde(default)]
    pub spots: Vec<CatSpot>,
}

fn default_eye_top() -> String {
    "#d4f044".to_string()
}

pub fn builtin_cats() -> Vec<CatSkinConfig> {
    vec![
        CatSkinConfig {
            id: "black".to_string(),
            name: "小黑猫".to_string(),
            emoji: Some("🐈‍⬛".to_string()),
            builtin: true,
            fur_color: "#141314".to_string(),
            fur_secondary_color: None,
            outline_color: None,
            leg_line_color: Some("rgba(210, 212, 216, 0.64)".to_string()),
            pattern: Some("solid".to_string()),
            mask_color: None,
            forehead_bridge_color: None,
            flank_color: None,
            belly_bib_color: None,
            stripe_color: None,
            calico_patch_color: None,
            ear_outer_color: Some("#141314".to_string()),
            ear_tip_color: None,
            ear_inner_color: None,
            ear_tuft_color: None,
            tail_color: Some("#141314".to_string()),
            tail_tip_color: None,
            tail_fluffy: Some(false),
            tail_stripes: Some(false),
            eye_color_top: "#d4f044".to_string(),
            eye_color_bottom: Some("#d4f044".to_string()),
            pupil_color: Some("#0e0e10".to_string()),
            eye_catchlight: Some(false),
            eye_rim_color: None,
            squint_color: Some("#d4f044".to_string()),
            squint_glow_color: None,
            nose_color: None,
            mouth_color: None,
            blush_color: None,
            whisker_color: Some("rgba(205, 208, 214, 0.54)".to_string()),
            arm_color: Some("#141314".to_string()),
            paw_color: Some("#141314".to_string()),
            paw_outline_color: None,
            arm_crease_color: Some("rgba(216, 218, 222, 0.64)".to_string()),
            accent_color: Some("#d2f244".to_string()),
            accent_side_color: Some("#8cb014".to_string()),
            ..Default::default()
        },
        CatSkinConfig {
            id: "test-boy".to_string(),
            name: "Ning".to_string(),emoji:Some("✧".to_string()),builtin:true,
            fur_color:"#efa8b9".to_string(),eye_color_top:"#704c3e".to_string(),
            accent_color:Some("#b68b71".to_string()),accent_side_color:Some("#704c3e".to_string()),
            ..Default::default()
        },
        CatSkinConfig {
            id: "outline-boy".to_string(),
            name: "线条少年".to_string(),
            emoji: Some("✎".to_string()),
            builtin: true,
            fur_color: "#efa8b9".to_string(),
            eye_color_top: "#bd8495".to_string(),
            accent_color: Some("#e3a7b9".to_string()),
            accent_side_color: Some("#bd8495".to_string()),
            ..Default::default()
        }
    ]
}

pub fn all_cats() -> Vec<CatSkinConfig> { builtin_cats() }

pub fn normalize_cat_id(id: &str) -> &'static str {
    match id {
        "test-boy" | "dafeiyu" | "pink-boy" => "test-boy",
        "outline-boy" => "outline-boy",
        _ => "black",
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn catalog_has_exactly_three_characters() {
        assert_eq!(all_cats().iter().map(|c|c.id.as_str()).collect::<Vec<_>>(),vec!["black","test-boy","outline-boy"]);
        assert_eq!(all_cats()[1].name,"Ning");
    }
    #[test] fn removed_ids_cannot_restore_a_removed_character() {
        for id in ["dafeiyu","pink-boy"] {assert_eq!(normalize_cat_id(id),"test-boy");}
        for id in ["ragdoll","orange-tabby","calico","siamese","tuxedo","old-custom"] {assert_eq!(normalize_cat_id(id),"black");}
        assert_eq!(normalize_cat_id("outline-boy"),"outline-boy");
    }
    #[test] fn classic_palette_is_unchanged() {
        let black=all_cats().remove(0);assert_eq!(black.fur_color,"#141314");assert_eq!(black.eye_color_top,"#d4f044");
        assert_eq!(black.accent_color.as_deref(),Some("#d2f244"));assert_eq!(black.tail_color.as_deref(),Some("#141314"));
    }
}
