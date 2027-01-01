# B09 | GUIDE overlay

**Acceptance** — Outline the intended control within four physical pixels at 100%, 125%, 150% and 200% DPI, including a display left of primary. A stale target or layout clears the outline. GUIDE never injects input.

**Design** — Native UIA bounds are physical screen coordinates. Keep signed desktop offsets. Convert monitor-relative logical rectangles with the scale of the owning monitor only. Use a transparent, nonactivating, hit-test-transparent WPF outline placed through SetWindowPos. Keep observation and placement separate from input dispatch. A timer checks foreground, monitor bounds, DPI, window placement and current reference. A lost or changed target removes the outline. Only explicitly approved UIA targets may be drawn.

**Tests** — Model mixed-DPI monitor layouts and render a live outline on the dedicated Windows fixture. Check physical geometry, transparent extended styles, foreground ownership and stale invalidation. Retain all capture and password assertions. Use a reviewed rollback if the overlay takes focus.
