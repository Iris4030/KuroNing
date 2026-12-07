//! Adapted from qianyiai/KuroCat v5.1.8 (MIT): event-invalidated, short-lived hit-test geometry.
use std::time::{Duration, Instant};
#[derive(Clone, Copy, Debug)]
pub(crate) struct MacWindowGeomSnapshot {
    pub visible: bool,
    pub scale_factor: f64,
    pub x: i32,
    pub y: i32,
    pub w: u32,
    pub h: u32,
    pub refreshed_at: Instant,
}

impl MacWindowGeomSnapshot {
    pub(crate) fn is_fresh(&self, now: Instant, max_age: Duration) -> bool {
        now.saturating_duration_since(self.refreshed_at) < max_age
    }
}

#[derive(Default)]
pub(crate) struct MacWindowGeomCache {
    snap: Option<MacWindowGeomSnapshot>,
}

impl MacWindowGeomCache {
    pub(crate) fn get_fresh(&self, now: Instant, max_age: Duration) -> Option<MacWindowGeomSnapshot> {
        self.snap.filter(|s| s.is_fresh(now, max_age))
    }

    pub(crate) fn store_full(
        &mut self,
        visible: bool,
        scale_factor: f64,
        x: i32,
        y: i32,
        w: u32,
        h: u32,
        now: Instant,
    ) {
        self.snap = Some(MacWindowGeomSnapshot {
            visible,
            scale_factor,
            x,
            y,
            w,
            h,
            refreshed_at: now,
        });
    }

    pub(crate) fn invalidate(&mut self) {
        self.snap = None;
    }
}


#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn cache_expires_and_changes_invalidate_old_coordinates() {
        let now=Instant::now();let ttl=Duration::from_millis(400);let mut c=MacWindowGeomCache::default();
        assert!(c.get_fresh(now,ttl).is_none());
        c.store_full(true,2.0,-1600,200,840,880,now);
        let s=c.get_fresh(now+Duration::from_millis(399),ttl).unwrap();assert_eq!((s.x,s.w,s.scale_factor),(-1600,840,2.0));
        assert!(c.get_fresh(now+ttl,ttl).is_none());
        c.invalidate();assert!(c.get_fresh(now,ttl).is_none());
    }
}
