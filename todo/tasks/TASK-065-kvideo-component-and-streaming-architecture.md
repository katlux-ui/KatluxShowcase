# [TASK-065] Universal Video Player Component (`<KVideo>`) & Streaming Architecture

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/toolkit` (`components/KVideo/**`, `composables/**`), `@katlux/providers` (`services/RequestProvider/**`)
- **Related Files**:
  - `packages/katlux-toolkit/src/runtime/components/KVideo/KVideo.vue`
  - `packages/katlux-toolkit/src/runtime/components/KVideo/KVideo.logic.ts`
  - `packages/katlux-toolkit/src/runtime/composables/useUserMedia.ts`
  - `packages/katlux-providers/services/RequestProvider/RealtimeProvider.ts`
- **Assignee**: Unassigned

---

## 1. Problem Statement & Motivation

Katlux needs a modern, responsive, and accessible video player component (`<KVideo>`) to support:
- Standard video playback (MP4, WebM, OGG).
- HTTP Live Streaming (HLS `.m3u8`) and MPEG-DASH (`.mpd`) live and on-demand video streams.
- Direct `MediaStream` binding (e.g. `srcObject` for local webcams, screen sharing, and remote WebRTC video tracks).
- Responsive UI controls conforming to Katlux design tokens and WAI-ARIA accessibility guidelines (keyboard controls, picture-in-picture, fullscreen, playback speed, captions, and live DVR buffer scrubbing).

---

## 2. Architecture & Streaming Protocols

### 2.1. How Are Videos & Live Streams Handled?

Raw video frames should **not** be transported over raw WebSockets because WebSockets use TCP (head-of-line blocking, high retransmission latency for large video packets). Instead, the architecture establishes a clean separation of concerns:

```
┌────────────────────────────────────────────────────────────────────────┐
│                        <KVideo> Player Engine                          │
└───────────────┬────────────────────────┬───────────────────────────────┘
                │                        │
       [Media Transport]        [Signaling & Metadata]
                │                        │
  ┌─────────────┴─────────────┐   ┌──────┴───────────────────────────────┐
  │  1. Video Stream Engine   │   │  2. RealtimeProvider (TASK-006)       │
  │  - HLS (.m3u8) / DASH     │   │  - WebRTC SDP / ICE Signaling        │
  │  - Native HTML5 / MSE     │   │  - Viewer count & live chat          │
  │  - MediaStream / WebRTC   │   │  - Synchronized playback (watch party)│
  │  - Browser Video Codecs   │   │  - Stream online/offline events      │
  └───────────────────────────┘   └──────────────────────────────────────┘
```

1. **HTTP Live Streaming (HLS) & DASH (`src="https://.../stream.m3u8"`)**:
   - Uses native browser HLS playback where supported (Safari / iOS).
   - On browsers requiring Media Source Extensions (MSE), lazily imports a lightweight HLS engine via dynamic import to maintain zero-bundle overhead for standard MP4 usage.
2. **WebRTC & Local Webcam (`:stream="mediaStream"`)**:
   - `<KVideo>` accepts a native browser `MediaStream` object and binds it directly to the HTML5 video element's `srcObject`.
   - Ultra-low latency (<500ms) for real-time camera feeds and video calls.
3. **Role of WebSocket / `RealtimeProvider` (`[TASK-006]`)**:
   - Used for **Signaling & State Orchestration**, not raw codec video frames:
     - Exchanging WebRTC SDP offers/answers and ICE candidate signaling between peers.
     - Synchronized playback for co-watching (sync play, pause, seek across clients).
     - Live stream telemetry (live viewer counts, stream health, broadcast start/stop events).

---

## 3. Webcam & Video Chat Strategy: Avoiding Overengineering

### Recommendation on Scope:
- **What belongs in Katlux (`@katlux/toolkit`)**:
  1. `<KVideo :stream="mediaStream">`: A clean, high-performance display component that can render camera inputs and WebRTC remote streams with mirror mode (`flipped: boolean`), aspect ratio presets, picture-in-picture, and muted state controls.
  2. `useUserMedia(options)`: A headless, reactive Vue composable managing camera/microphone permissions, device selection (`deviceId`), constraints (`resolution`, `facingMode`), and tracks (`toggleAudio()`, `toggleVideo()`).
  3. Video Call Layout Grid: Combining `<KGrid>` with multiple `<KVideo>` instances easily yields responsive 1-on-1 or multi-party video call layouts.
- **What should remain application-level (Not in core Katlux)**:
  - Full-stack chat applications (room authentication, TURN server credentials/billing, user participant rosters, persistent chat message databases).
  - Bundling an entire opinionated WebRTC conference app into Katlux would bloat the UI toolkit and violate project isolation standards. Katlux provides the **primitives** (video player, webcam composable, real-time signaling via `RealtimeProvider`).

---

## 4. Component Specification: `<KVideo>`

### Props
| Prop | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `src` | `string \| undefined` | `undefined` | Source URL for video file (`.mp4`, `.webm`) or stream (`.m3u8`, `.mpd`) |
| `stream` | `MediaStream \| undefined` | `undefined` | Direct `MediaStream` object (webcam, screen capture, WebRTC track) |
| `poster` | `string` | `undefined` | Thumbnail/poster image URL shown before playback |
| `autoplay` | `boolean` | `false` | Automatic playback start (muted by default if autoplay is blocked) |
| `controls` | `boolean` | `true` | Show custom Katlux themed playback controls |
| `muted` | `boolean` | `false` | Initial audio mute state |
| `loop` | `boolean` | `false` | Loop video playback |
| `flipped` | `boolean` | `false` | Mirrors video horizontally (essential for self-view webcams) |
| `isLive` | `boolean` | `false` | Renders a "LIVE" indicator badge and adapts timeline for DVR live buffers |
| `aspectRatio` | `string` | `'16/9'` | Aspect ratio constraint (`'16/9'`, `'4/3'`, `'1/1'`, `'9/16'`) |
| `playbackRates` | `number[]` | `[0.5, 0.75, 1, 1.25, 1.5, 2]` | Available playback speed multipliers |

### Slots
- `#controls`: Custom user playback controls overlay.
- `#overlay`: Content overlaid over video (e.g. watermarks, webcam status badges, live chat overlay).
- `#loading`: Custom loading spinner while buffering.

### Events
- `@play`, `@pause`, `@ended`: Playback lifecycle events.
- `@timeupdate`: Current playback timestamp updates.
- `@volumechange`: Volume/mute toggle updates.
- `@fullscreenchange`: Fullscreen mode toggling.
- `@error`: Video load or playback errors.

---

## 5. Composable Specification: `useUserMedia`

```ts
const {
  stream,          // Ref<MediaStream | null>
  devices,         // Ref<MediaDeviceInfo[]>
  selectedCamera,  // Ref<string>
  selectedMic,     // Ref<string>
  isStreaming,     // Ref<boolean>
  isVideoEnabled,  // Ref<boolean>
  isAudioEnabled,  // Ref<boolean>
  error,           // Ref<Error | null>
  start,           // (constraints?: MediaStreamConstraints) => Promise<MediaStream>
  stop,            // () => void
  toggleVideo,     // (enabled?: boolean) => boolean
  toggleAudio      // (enabled?: boolean) => boolean
} = useUserMedia({
  video: true,
  audio: true,
  autoStart: false
})
```

---

## 6. Acceptance Criteria

- [ ] **`<KVideo>` Component (`packages/katlux-toolkit/src/runtime/components/KVideo/`)**:
  - Implement `<KVideo>` supporting both `src` URLs and direct `stream` (`MediaStream`) input.
  - Implement themed controls (play/pause, timeline scrubber, volume/mute slider, fullscreen, picture-in-picture, playback rate picker) using Katlux design tokens.
  - Support `flipped` prop for mirrored webcam self-view.
  - Support `isLive` mode displaying a live indicator badge and buffering behavior.
  - Full keyboard accessibility (Space to play/pause, Left/Right arrows to seek, M to mute, F for fullscreen).
- [ ] **`useUserMedia` Composable (`packages/katlux-toolkit/src/runtime/composables/useUserMedia.ts`)**:
  - Implement camera/microphone enumeration and capture with reactive toggles for audio/video tracks.
  - Handle browser permission denials and device disconnects gracefully.
  - Automatic stream track cleanup on component unmount (`onScopeDispose`).
- [ ] **Auto-Imports & Skill Sync**:
  - Register `KVideo` and `useUserMedia` in Nuxt module auto-imports.
  - Update `.agents/skills/katlux-components/` with `KVideo.md`.
- [ ] **Showcase & Tests**:
  - Unit tests for `<KVideo>` logic and `useUserMedia` lifecycle/track toggles.
  - Showcase page `/components/video` demonstrating standard video, live HLS streaming, and interactive webcam capture with mirrored preview.

