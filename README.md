# CrowdWise
**Predict. Prevent. Protect.**

AI-Powered Predictive Crowd Management System for India's Mass Gatherings

> "121 people died in the Kumbh Mela stampede in January 2025. Authorities had no real-time crowd data. CrowdWise is built so that never happens again."

---

## The Problem

Every year, stampedes at mass gatherings kill hundreds of people. The pattern is always the same — a crowd builds too fast, nobody realises how dangerous it has become, and by the time authorities respond, people are already dying.

| Incident | Year 
|---|---|---|
| Kumbh Mela, Prayagraj | 2025 
| Chamunda Devi Temple, Jodhpur | 2008 
| Elphinstone Road Station, Mumbai | 2017
| Siddhivinayak Temple, Mumbai | 2005 

Current crowd management in India relies on police officers doing visual headcounts and communicating by radio. By the time a dangerous situation is spotted and reported, it is already a crisis. There is no early warning system, no predictive capability, no automated response — only reaction after the damage is done.

---

## The Vision

CrowdWise is a predictive public safety system. It monitors crowd density as a collective phenomenon, detects dangerous build-up before it becomes critical, and automatically coordinates a safety response across all stakeholders simultaneously.

The full system is designed for deployment at:

- Religious venues
- Major festivals — Ganesh Chaturthi, Kumbh Mela, Navratri
- Stadiums and large public event venues

**Core innovation: 15-minute advance warning.** CrowdWise predicts dangerous crowd density before it reaches critical levels, giving authorities meaningful time to act rather than react.


### End-to-End Workflow

**Before the Event**

1. The authority uploads the venue floor plan (image or PDF)
2. The system analyzes the layout, identifies entry and exit gates, pathways, and open zones
3. The venue is divided into named zones with calculated safe capacity for each
4. Primary routes, alternate routes, and emergency evacuation paths are mapped
5. A pre-event report is generated with bottleneck locations and signboard placement recommendations

**During the Event**

1. CCTV cameras stream live video to the AI processing engine
2. Computer vision counts people in each zone every second
3. Each zone is classified in real time — SAFE / MODERATE / DANGER / EMERGENCY
4. If predicted density will exceed the safe threshold within 15 minutes, an automatic alert fires
5. The SmartRoute engine calculates the safest alternate crowd path using Dijkstra's algorithm
6. Digital signboards update automatically with multilingual safety instructions
7. Field officers receive push notifications with GPS-assigned zone responsibilities
8. The operator dashboard shows a live heatmap, zone-by-zone status, and ranked route options

---

## Working Prototype

This repository contains a **basic software prototype of CrowdWise** that demonstrates the core intelligence layer of the system. It includes real-time crowd detection, zone monitoring, predictive alerts, SmartRoute path optimization, heatmap visualization, and multilingual safety alerts running on a standard laptop.

The prototype focuses on the **AI software layer** and does not include physical IoT sensors, field officer mobile applications, or large-scale CCTV integration, which are planned for future deployment.

### Key Features
- **Real-Time Person Detection:** YOLOv8 detects and counts people from live video feeds.
- **Multi-Zone Monitoring:** Tracks crowd density across zones such as Entry, Queue, Sanctum, and Exit.
- **Predictive Alerts:** Forecasts crowd density up to 15 minutes in advance.
- **SmartRoute Engine:** Suggests the safest movement routes using a graph-based algorithm.
- **Multilingual Signboard:** Dynamic safety instructions in Hindi and English.
- **Heatmap & Flow Map:** Visualizes crowd density and recommended routes.
- **Demo Simulator:** Predefined scenarios to demonstrate different crowd conditions.

## Tech Stack

### Prototype (This Repository)

| Technology | Purpose |
|---|---|
| Python 3.10+ | Backend language |
| Flask 2.3+ | Web framework and REST API |
| YOLOv8 (Ultralytics) | Real-time person detection |
| OpenCV 4.8+ | Video capture and frame processing |
| NumPy | Polynomial regression prediction |
| Chart.js | Live crowd count graph |
| HTML5 Canvas | Heatmap and flow map rendering |
| Dijkstra algorithm (custom) | Graph-based route optimization |

---

## Installation

**Requirements:** Python 3.10 or higher. A webcam is optional — the simulation mode runs without one.

```bash
git clone https://github.com/Sana-17-Cipher/CROWDWISE.git
cd CROWDWISE
pip install flask opencv-python ultralytics numpy Pillow scikit-learn werkzeug
python app.py
```

Open in browser: `http://127.0.0.1:5000`

**Running without a webcam:**
Click the AUTO DEMO button in the top-right corner. The system will automatically cycle through all four crowd scenarios — Safe, Moderate, Danger, and Emergency — with the heatmap, signboard, SmartRoute panel, and zone boards all updating live. No hardware required.
---

## Impact

| Performance Metric | Target |
|---|---|
| Advance warning time | 15 minutes before critical density |
| Detection latency | Under 3 seconds |
| Alert response time | Under 5 seconds |
| Crowd count accuracy | Above 90 percent |
| System uptime | Above 99 percent |


**Privacy Commitment**

CrowdWise does not use face recognition technology. It does not track or profile individuals. It collects only anonymous crowd density data and is designed for full compliance with applicable data protection regulations.

---

## Author

Sankari Pillai

Built for hackathon 🎯