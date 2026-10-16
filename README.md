# 🎓 Campus Chaos — Mobile Party Game Platform

A real-time, native mobile multiplayer party game designed specifically for university students and classmates. Everyone joins on their own phone using a 6-character room code.

---

## 🎮 Game #1: Campus Mafia (Built-in)
* **Automated Game Master**: Atmospheric audio, synchronized timers, and zero players having to sit out as moderator.
* **Silent Haptic Night**: Phones vibrate silently in each player's hand when their secret role acts.
* **Anti-Cheat Role Isolation**: The game server only delivers private information to authorized devices.
* **Ghost Mode**: Dead players enter Ghost Mode to chat secretly in the ghost lounge and guess who the Mafia is.
* **Roles included**: Campus Mafia, Doctor, Detective, Honest Students, and the Expelled Jester.

---

## 📁 Project Structure

```
party-game/
├── backend/                  # FastAPI Python WebSocket Server
│   ├── app/
│   │   ├── main.py           # REST APIs + WebSocket endpoint
│   │   ├── rooms.py          # Real-time room manager & ticker
│   │   ├── models.py         # Pydantic schemas
│   │   └── games/
│   │       ├── base.py       # Base game engine interface
│   │       └── mafia.py      # Campus Mafia state machine
│   └── test_mafia_flow.py    # Automated test suite
│
├── mobile/                   # React Native (Expo) TypeScript Mobile App
│   ├── App.tsx               # Root screen orchestrator
│   └── src/
│       ├── components/       # Avatar, RoleBadge, etc.
│       ├── screens/          # HomeScreen, LobbyScreen, MafiaGameScreen
│       └── services/         # WebSocket client
│
├── run_backend.sh            # One-click script to start backend (port 8001)
└── run_mobile.sh             # One-click script to start Expo mobile server
```

---

## 🚀 How to Run & Test

### 1. Start the Backend Server
In your first terminal:
```bash
./run_backend.sh
```
The server will start at `http://0.0.0.0:8001`.

### 2. Start the Mobile App
In your second terminal:
```bash
./run_mobile.sh
```

### 3. Playing with Friends on Phones:
1. Make sure your computer and your phones are connected to the same Wi-Fi.
2. In the mobile app's top-right settings gear (⚙️), enter your computer's Wi-Fi IP address (e.g., `10.18.32.155` or `192.168.x.x`).
3. Scan the Expo QR code using the **Expo Go** app on your Android or iPhone.
4. Have 1 player tap **"Create New Party Room"** to get a 6-letter room code (e.g. `ABC123`).
5. All other classmates enter the room code to join the lobby and start playing!
