# P2P Web Share

> **Direct browser-to-browser file transfer using WebRTC DataChannels.**  
> No file data ever touches the server. Fully peer-to-peer.

---

## What It Does

P2P Web Share lets you transfer files directly between two browsers using WebRTC. The sender generates a short room link, shares it with the receiver, and the file travels directly between the two browsers — the Node.js server is only used for the initial connection handshake (signaling) and never handles any file data.

---

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                        SIGNALING ONLY                       │
│                                                             │
│   Sender Browser ──────── Node.js Server ──── Receiver Browser │
│        │         offer/answer/ICE         │                 │
│        │                                  │                 │
│        └──────────── WebRTC DataChannel ──┘                 │
│                    (direct P2P — file data)                 │
└─────────────────────────────────────────────────────────────┘
```

### Signaling Phase (via Node.js + Socket.io)
The server relays three types of messages to establish the WebRTC connection:

| Message | Direction | Purpose |
|---|---|---|
| `offer` | Sender → Receiver | SDP offer from sender |
| `answer` | Receiver → Sender | SDP answer from receiver |
| `ice-candidate` | Both directions | Network path discovery |

Once the WebRTC handshake completes, the signaling server's job is done. **It never sees file data.**

### Data Transfer Phase (via WebRTC RTCDataChannel)
- A named `RTCDataChannel` (`"fileTransfer"`) is created by the sender
- File is read in **64 KB chunks** using the `FileReader` API
- Each chunk is sent via `dataChannel.send(ArrayBuffer)` — direct P2P
- A **backpressure mechanism** (`bufferedAmountLowThreshold`) prevents the browser's buffer from overflowing, ensuring the progress bar reflects real network speed
- A **SHA-256 hash** (computed via `window.crypto.subtle`) is sent after all chunks and verified by the receiver to guarantee file integrity

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 19 + Vite |
| Styling | Tailwind CSS v4 |
| P2P Transport | WebRTC `RTCPeerConnection` + `RTCDataChannel` |
| Signaling | Node.js + Express + Socket.io |
| File Integrity | Web Crypto API (`SHA-256`) |

---

## Project Structure

```
p2p-webshare/
├── client/                     # React + Vite frontend
│   └── src/
│       ├── hooks/
│       │   └── useWebRTC.js    # Core WebRTC logic (RTCPeerConnection, DataChannel, SHA-256)
│       ├── components/
│       │   ├── DropZone.jsx    # File selection UI + sender status
│       │   ├── ProgressBar.jsx # Transfer progress + speed indicator
│       │   └── StatusBadge.jsx # Connection state badge
│       ├── App.jsx             # Routes sender/receiver views
│       └── index.css           # Tailwind v4 import
│
└── server/
    └── index.js                # Signaling server (offer/answer/ICE relay ONLY)
```

---

## How It Works — Step by Step

```
1. Sender opens the app → clicks "Create Room"
   → Socket.io connects to server → server assigns a room ID
   → Sender gets a shareable link

2. Receiver opens the link → joins the room via Socket.io

3. WebRTC Handshake begins:
   a. Sender creates RTCPeerConnection + RTCDataChannel("fileTransfer")
   b. Sender calls createOffer() → emits "offer" to server
   c. Server relays "offer" to Receiver
   d. Receiver calls createAnswer() → emits "answer" to server
   e. Server relays "answer" to Sender
   f. Both sides exchange ICE candidates via server
   → DataChannel opens (onopen fires)

4. File Transfer begins (100% P2P — server not involved):
   a. Sender sends JSON metadata (filename, size, type)
   b. Sender reads file in 64KB chunks → sends each as ArrayBuffer
   c. Backpressure: pauses when DataChannel buffer > 1MB
   d. Sender computes SHA-256 of file → sends in "done" message

5. Receiver reassembles chunks → verifies SHA-256 hash → triggers download
```

---

## Running Locally

### Prerequisites
- Node.js 18+
- npm

### 1. Start the signaling server
```bash
cd server
npm install
node index.js
# Server running on port 3001
```

### 2. Start the frontend
```bash
cd client
npm install
npm run dev
# Vite dev server on http://localhost:5173
```

### 3. Transfer a file
1. Open `http://localhost:5173` in **Browser A** (Sender)
2. Drop or select a file — a share link is generated
3. Open the share link in **Browser B** (Receiver)
4. Transfer starts automatically

> To test true P2P, open the receiver in a **different browser or device on the same network**.

---

## Key Implementation Details

### `RTCPeerConnection` (useWebRTC.js)
```js
const pc = new RTCPeerConnection({
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
});
```

### DataChannel creation (Sender side)
```js
const dc = pc.createDataChannel('fileTransfer');
dc.onopen = () => sendFile(dc, file);
```

### DataChannel reception (Receiver side)
```js
pc.ondatachannel = (event) => {
  event.channel.binaryType = 'arraybuffer';
  event.channel.onmessage = handleDataChannelMessage;
};
```

### SHA-256 Integrity Check
```js
// Sender — after all chunks sent:
const fileHash = await crypto.subtle.digest('SHA-256', fullBuffer);

// Receiver — after reassembly:
const computedHash = await crypto.subtle.digest('SHA-256', receivedBuffer);
if (computedHash !== receivedHash) { /* reject */ }
```

---

## Limitations

- **Max file size:** 50 MB (UI-enforced limit for demo purposes)
- **TURN server:** Not configured — may fail if both peers are behind symmetric NAT. Works reliably on the same network or across most home/campus networks.
- **One-to-one only:** Each room supports exactly one sender and one receiver.

---

## Project Context

This project was built for **MARS Open Projects 2026** under the project brief:  
*"P2P Web Share — Direct Browser-to-Browser File Transfer using WebRTC, Node.js, and React.js"*

The core requirement — that file data must never pass through the server — is satisfied by design. The Node.js server is a pure signaling relay. All binary file data travels exclusively over the `RTCDataChannel`.
