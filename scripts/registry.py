"""Generate the shared desktop application directory from its reviewed catalogue."""
import json,re
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
groups={
"Intelligence": """AI Chat|MessagesSquare|Talk with a local or configured AI model.
Deep Thinking|BrainCircuit|Work through a question and check its assumptions.
Deep Research|Telescope|Collect sources and investigate evidence.
AI Council|Orbit|Compare independent model reviews and synthesize an answer.
Model Arena|Columns2|Compare responses side by side and record a vote.
Agents|Workflow|Review a proposed sequence of authorized actions.
Custom Assistants|Bot|Save reusable instructions for an assistant.
Prompt Lab|FlaskConical|Write, test and refine prompts.
Memory Galaxy|Waypoints|Explore and edit saved memory.
Artifacts|PanelsTopLeft|Edit and preview sandboxed web artifacts.
Infinite Canvas|Spline|Arrange notes and ideas on an open canvas.
Project Time Machine|History|Inspect and restore saved record versions.""",
"Professional":"""Developer Studio|SquareCode|Edit source files and inspect project changes.
Writer|FilePenLine|Write, format and export documents.
Sheets|Table2|Edit tables, calculate formulas and exchange spreadsheets.
Slides|Presentation|Compose and present a slide deck.
PDF Studio|Files|Read and organize PDF documents.
Data Lab|ChartNoAxesCombined|Inspect datasets and compute statistics.
Business Studio|BriefcaseBusiness|Prepare editable business documents.
Project Manager|Kanban|Track project work on a board.
Automation Studio|GitBranch|Build and inspect device automation rules.
Meeting Assistant|MicVocal|Capture notes and organize meeting records.
API Laboratory|Braces|Compose and inspect supported API requests.
Database Studio|Database|Query a local SQL workspace.""",
"Creative":"""Image Studio|Image|Adjust and export images.
Video Studio|Clapperboard|Work with video clips.
Animation Studio|FlipHorizontal2|Compose motion and animation.
Audio Studio|AudioLines|Capture and edit audio.
Music Laboratory|Music2|Compose patterns and melodies.
Podcast Studio|Podcast|Record spoken audio.
Voice Studio|Speech|Listen to text using installed voices.
Design Studio|PenTool|Create compositions from editable shapes.
3D Studio|Box|Inspect and transform 3D objects.
Pixel Art Studio|Grid2X2|Draw in a pixel grid.
Wallpaper Studio|Wallpaper|Design custom backgrounds.
Icon Studio|Shapes|Create small graphic assets.""",
"Hardware":"""Electronics Studio|CircuitBoard|Connect boards and explore low-voltage experiments.
Firmware Studio|Cpu|Inspect board firmware and setup instructions.
IoT Centre|RadioTower|Register devices and inspect readings.
Smart Home|HousePlug|Organize devices and scenes.
Circuit Lab|Cable|Explore low-voltage circuit behavior.
Pinout Explorer|Pin|Inspect supported board pins.
Serial Monitor|Cable|Read serial device messages.
Serial Plotter|ChartSpline|Plot time-series readings.
Robotics Centre|Cog|Inspect approved low-voltage controls.
Hardware Diagnostics|Activity|Review connectivity and device logs.
Physical Digital Twin|Boxes|View reported device state.""",
"Education":"""AI Tutor|GraduationCap|Study a question with a configured model.
Study Notebook|NotebookPen|Organize learning notes.
Flashcards|GalleryHorizontalEnd|Practice recall with saved cards.
Exam Studio|ClipboardCheck|Take quizzes and review answers.
Language Academy|Languages|Practice vocabulary and pronunciation.
Mathematics Lab|Sigma|Explore equations and graphs.
Physics Lab|Weight|Experiment with motion.
Chemistry Lab|Atom|Explore molecular structures.
Astronomy Explorer|Orbit|Investigate orbital motion.
Programming Academy|Binary|Learn algorithms with interactive exercises.
Biology Explorer|Leaf|Explore biological systems.""",
"Entertainment":"""Paws & Tides|Fish|Cast a line, collect fish and customize your cat.
Virtual Companion|Cat|Spend time with your companion.
Aquarium|Waves|Watch the fish you have collected.
Digital Garden|Sprout|Plant and tend a garden.
Cat Café|Coffee|Serve visitors in a cozy café.
Arcade|Gamepad2|Play quick arcade games.
Puzzle World|Puzzle|Exercise logic and memory.
Space Explorer|Rocket|Pilot a spacecraft.
Adventure World|Map|Explore an interactive adventure.
Virtual Piano|Piano|Play a synthesized keyboard.
Racing|Flag|Drive a racing course.
Terrarium|Flower2|Grow a miniature ecosystem.""",
"Personal":"""Calendar|CalendarDays|Plan events and upcoming commitments.
Tasks|ListChecks|Organize and complete tasks.
Finance|Wallet|Record and inspect personal finances.
Journal|BookHeart|Keep a private local journal.
Meal Planner|CookingPot|Plan meals and groceries.
Fitness Journal|HeartPulse|Track exercise sessions.
Career Centre|Briefcase|Track job applications.
Travel Planner|MapPinned|Organize trips and itineraries.
Document Vault|LockKeyhole|Store encrypted local documents.
Focus Timer|Timer|Start a timed focus session.
Digital Safety Centre|ShieldCheck|Review personal digital safety practices.
Habit Tracker|CalendarCheck|Track routines over time.""",
"System":"""Settings|Settings2|Adjust workspace behavior and accessibility.
File Explorer|FolderOpen|Find and inspect saved workspace records.
Theme Studio|Palette|Change the workspace environment.
Atmosphere Studio|AudioWaveform|Mix original procedural ambience.
Model Manager|Cpu|Inspect inference providers and models.
Privacy Centre|Fingerprint|Manage local data and privacy.
Resource Monitor|Gauge|Inspect actual runtime and storage measurements.
Extension Manager|Blocks|Install permission-scoped declarative extensions.
Notification Centre|Bell|Review workspace notifications.
Backup Centre|Archive|Export or merge a local workspace backup.
Personalization Studio|SlidersHorizontal|Save and restore your workspace profile.""",
}
groups["Creative"]+="\nLive Multimodal Assistant|ScanFace|Capture permitted camera and screen inputs."
extra=[("Productivity Hub","ClipboardList","See due tasks, recent documents, and AI drafts in one place.","Professional"),("Build Anything","WandSparkles","Generate a sandboxed application with a configured model.","Intelligence")]
base={"Intelligence":"intelligence","Professional":"professional","Hardware":"hardware","Creative":"creative","Entertainment":"games","Education":"life","Personal":"life","System":"system"}
overrides={"atmosphere-studio":"creative","virtual-piano":"creative","model-manager":"intelligence","ai-tutor":"intelligence","memory-galaxy":"life","infinite-canvas":"life","automation-studio":"hardware"}
AI={"ai-chat","deep-thinking","ai-council","model-arena","ai-tutor","agents","prompt-lab","build-anything","custom-assistants"}
DEVICE={"electronics-studio","firmware-studio","iot-centre","smart-home","serial-monitor","serial-plotter","robotics-centre","hardware-diagnostics","physical-digital-twin"}
MEDIA={"image-studio","video-studio","live-multimodal-assistant","audio-studio","podcast-studio","voice-studio","meeting-assistant"}
LOCAL={"settings","resource-monitor","notification-centre","backup-centre","extension-manager","file-explorer","privacy-centre","personalization-studio","focus-timer","virtual-piano","pinout-explorer"}
entries=[]
for group,rows in groups.items():
    for line in rows.splitlines():
        name,icon,desc=line.split("|")
        extra.append((name,icon,desc,group))
for name,icon,desc,group in extra:
    slug=re.sub("[^a-z0-9]+","-",name.lower().replace("&","and").replace("é","e")).strip("-")
    module=overrides.get(slug,base[group])
    needs=[]
    if slug in AI: needs.append("AI features require a model")
    if slug=="deep-research": needs.append("Live search requires internet")
    if slug in DEVICE: needs.append("Physical hardware optional for available workflows")
    if slug in MEDIA: needs.append("Some features depend on device or local media engine")
    status="Implemented" if slug in LOCAL else "Partial"
    if not (ROOT/"web"/"modules"/module/"index.js").exists():status="Unavailable"
    permissions=["Local workspace storage"]
    if slug in {"live-multimodal-assistant","audio-studio","podcast-studio","meeting-assistant"}: permissions.append("User-approved media capture")
    if slug=="deep-research": permissions.append("Search the Crossref and Wikipedia indexes")
    if slug in DEVICE: permissions.append("Explicitly select and connect supported hardware")
    entries.append(dict(id=slug,name=name,icon=icon,description=desc,category=group,module=module,route="#app/"+slug,
        capabilities=[desc.rstrip(".")],permissions=permissions,dependencies=needs,status=status,offline=slug not in {"deep-research","build-anything","ai-council","model-arena","deep-thinking","ai-chat","ai-tutor"}))
(ROOT/"web"/"registry.json").write_text(json.dumps(entries,indent=2,ensure_ascii=False)+"\n")
