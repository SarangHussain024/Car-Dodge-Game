# 🏎️ Midnight Rush — Car Dodge Game

A fast-paced browser driving game built using pure frontend web technologies. Navigate through heavy midnight traffic, dodge obstacles, collect fuel, and maintain your combo streak to achieve the ultimate high score!

🎮 **[Play Live Demo Here](https://saranghussain024.github.io/Car-Dodge-Game/)**

---

## 🚀 Key Features

*   **Discrete Lane Mechanics:** Smooth, responsive vehicle transitions across a structured 4-lane highway (using `A`/`D` or Arrow keys).
*   **Dynamic Difficulty Scaling:** Obstacle spawn rates and velocities compound automatically as your distance and score increase.
*   **Pixel-Fair Collision Detection:** Utilizes a custom-padded internal hitbox mapping (scaled to 85% of the asset size) to ensure fair, accurate close-call clipping without frustrating bugs.
*   **Native Sound Synthesis:** Zero external media assets! Fully powered by the native browser **Web Audio API**—generating real-time engine hum frequencies, item collections sweeps, and explosive crash noise buffers on the fly.
*   **Combo & Multiplier System:** Rewards precise gameplay by scaling score multipliers for narrowly dodging multiple obstacle cars in a row.
*   **Persistent High Scores:** Integrated with browser `localStorage` to save and display your all-time best score across separate browsing sessions.
*   **Mobile Touch Controls:** Fully responsive interface that injects an on-screen control system for seamless mobile gameplay.

---

## 🛠️ Tech Stack

*   **Structure:** HTML5 Canvas & DOM Nodes
*   **Styling:** CSS3 (Premium Retro-Arcade Neon theme, Parallax scrolling, Hardware-accelerated animations)
*   **Logic Engine:** Vanilla JavaScript (`requestAnimationFrame` game loop, collision physics, state management)
*   **Audio Engine:** HTML5 Web Audio API (Oscillator-based sound synthesis)

---

## 🤖 Multi-Agent AI Workflow Strategy

This project was developed using a highly efficient multi-agent AI pipeline, leveraging the specialized strengths of distinct AI tools to deliver a polished end-product:

1.  **Z.ai (Base Architecture):** Generated the core layout, initial state configurations, file structuring, and primary game loops.
2.  **MiniMax (UI/UX Overhaul):** Transformed plain boxes into a premium neon-arcade theme, added parallax road lines, vehicle gradients, glowing effects, and responsive layout screens.
3.  **Grok (Logic Optimization & Polish):** Optimized the animation loops, resolved lane-bounding quirks, fixed collision fairness equations, ensured safe memory management, and commented the logic codebase cleanly.

---

## 🎮 How to Play

### Controls:
*   **Move Left:** Press `A` or `Left Arrow` / *Mobile: Tap Left side of screen*
*   **Move Right:** Press `D` or `Right Arrow` / *Mobile: Tap Right side of screen*
*   **Pause / Resume:** Press `P` or `Escape`

### Objectives:
1.  Dodge the oncoming traffic lines.
2.  Collect glowing coins/fuel tokens to boost your scores and sustain your meters.
3.  Avoid touching any vehicle boxes—a single collision triggers an instant crash!

---

## 📂 File Architecture

```text
├── index.html   # Main structural layouts, HUD matrices, and screen overlay states
├── style.css    # Neon visual formatting, typography, animations, and media queries
└── script.js     # Core engine loop, event controllers, sound nodes, and collision math
