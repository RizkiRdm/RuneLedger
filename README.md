# Runledger v2.0

**Stress-test your business before you spend real money.**

Runledger is a simple, visual planning tool for business owners, founders, and aspiring entrepreneurs. You can map out how orders move through your business, watch simulated orders flow step by step, catch problems like selling stock you do not have, and compare options side by side.

There is **no sign-up**, **no login**, and **no internet connection required** after your first visit. All of your projects stay privately on your own computer or phone.

> **Version note:** This guide covers **Runledger v2.0**. The internal calculation engine remains version **1.0.0** so your saved random seeds continue to reproduce the exact same numbers. Runledger is a decision-support tool—not a guaranteed prediction of real-world sales or profits.

![Runledger v2.0 landing page featuring the interactive live stock preview and 5-step pipeline](docs/screenshots/01-landing-page.png)

---

## What's New in v2.0

- **Guided Step-by-Step Tour:** First-time visitors get an automatic spotlight walkthrough from start to finish. Click **Guide** in the top bar anytime to replay it.
- **Interactive Flow Canvas (React Flow):** Drag, snap, zoom, pan, and wire steps visually on desktop, complete with a minimap and **Fit view** button.
- **Live Animated Simulations:** Clicking **Run** plays order pulses from the very first step all the way through your business flow, with **1x / 2x / 4x** speed, **Pause**, and **Skip to Results**.
- **Mobile Card-List View:** Phones automatically show a clean, touch-friendly card list instead of a cramped diagram (with an optional switch to view the graph).
- **No-Code Visual Rule Builder:** Adjust rules using plain-English dropdowns—or toggle into Expression mode for custom safe formulas.
- **Launch / Flash-Sale Demand Waves:** Test sudden 60% peak surges alongside steady, front-loaded, and burst order timing.
- **Plain-English Takeaways & Comparison Charts:** Instant headline summaries and side-by-side order and financial bar charts help you decide with confidence.
- **Refreshed Home Page:** A clearer overview with an interactive live stock preview, capability showcase, 4-step guide, template sandbox, and FAQ.

---

## Who This Tool Is For

Use Runledger when you want to answer practical questions such as:

- *"If 100 customers order and I only have 20 items in stock, how many sales do I miss?"*
- *"What happens if my team can only pack 10 orders per hour during a busy flash sale?"*
- *"How much does a 5% payment failure rate hurt my total revenue and margin?"*
- *"Could a policy mistake let my business promise items that are out of stock?"*

---

## End-to-End Walkthrough

### 1. Start from the Home Page & Explore Live Examples

Open Runledger to test an interactive preview right away. Drag the **Starting stock** slider to watch fulfilled orders, missed sales, payment failures, and net margin update live.

Click **Open Workspace** to build your own model, or jump into a built-in template (**Online Store**, **Violation Test**, or **High Capacity**).

---

### 2. Follow the Guided Tour (Anytime)

The first time you open the workspace, a gentle **6-step spotlight tour** walks you through managing local projects, dragging nodes, editing rules, configuring what-if scenarios, running live animations, and reading comparison charts.

- Click **Next** or **Back** to move at your own pace.
- Click **Skip tour** anytime to start exploring immediately.
- Click **Guide** in the top bar whenever you want to replay the walkthrough.

![Runledger v2.0 spotlight onboarding tour highlighting workspace controls](docs/screenshots/03-guided-tour.png)

---

### 3. Map Out Your Business (Model Builder)

Inside the **Model Builder** tab, arrange and connect the five building blocks of your business:

- **Demand Source** — how many orders arrive, over how many hours, and whether they arrive steadily or in a **Launch / flash-sale wave**.
- **Inventory Resource** — how much stock you start with, price/cost, and whether overselling is allowed.
- **Order Processor** — how many orders your team or system can handle each hour.
- **Payment Outcome** — the chance that a customer payment fails.
- **Cost & Revenue Ledger** — fixed operating costs, rejected-order penalties, and currency.

**Desktop canvas tips:**
- Drag nodes to rearrange them—they snap cleanly to a 20px grid.
- Scroll to zoom, drag empty space to pan, or click **Fit view** to center everything.
- Drag from a node's **right dot** to another node's **left dot** to connect steps.
- Use **Undo / Redo** (or `Ctrl/Cmd + Z`) if you change your mind.

**Visual rule editing:**
- Click any step to edit its numbers in the right-hand **Properties** panel.
- Open **Rules** or **Invariants** to use plain-English dropdowns (*"Pass when current stock is at least order size"*), or switch to **Expression** mode for custom formulas.

![Runledger v2.0 Model Builder powered by React Flow with minimap, zoom controls, and visual properties panel](docs/screenshots/02-model-builder.png)

---

### 4. Try Different "What-If" Cases (Scenario & Run)

Open the **Scenario & Run** tab to experiment safely without changing your original plan:

- Click **Duplicate** to copy your baseline scenario before editing numbers.
- Adjust stock, incoming demand, processing speed, payment failure rate, unit price/cost, or **Demand timing pattern**.
- Change the **Random seed** to test different streaks—or keep the same seed for fair, repeatable comparisons.
- Choose how to run your test:
  - **Run Simulation** — launches the live node-by-node animation and opens Results when done (or when you click **Skip to Results**).
  - **Start Step-by-Step Session** — pause, resume, or advance 10 events at a time.
  - **Run 20 Seeded Repeats** — runs 20 tests to show typical highs and lows.

![Runledger Scenario and Run screen with demand timing selector and editable assumptions](docs/screenshots/05-scenario-setup.png)

---

### 5. Watch Your Simulation Run Live

Whenever you click **Run** or **Run Simulation**, Runledger switches to the flow graph and animates order pulses moving from **Demand Source** through every connected step.

- Live counters update on each node and inside the playback bar as orders are fulfilled, rejected, or fail payment.
- Pick **1x**, **2x**, or **4x** speed to control how fast the animation plays.
- Click **Pause** to inspect what is happening at any simulated hour.
- Click **Skip to Results** at any moment to jump straight to your final numbers—skipping never changes a single outcome.

![Runledger v2.0 live node-by-node simulation animation with playback bar, speed presets, Pause, and Skip to Results](docs/screenshots/04-live-animation.png)

---

### 6. Read Your Takeaways & Results

When the animation finishes (or when you skip), **Results** gives you the full picture:

- **Plain-English takeaway** summarizing whether the plan stayed healthy, ran out of stock, or broke a safety rule.
- **Key totals** for fulfilled orders, rejected orders, failed payments, remaining stock, revenue, cost, and net margin.
- **Hourly charts** showing order spikes and ending stock levels.
- **Event History** listing every simulated order in exact chronological order, with search, filters, and spreadsheet (CSV) export.

![Runledger Results summary displaying plain-English takeaway, totals, and hourly charts](docs/screenshots/06-results-summary.png)

---

### 7. Catch Broken Rules Early (Violations)

If a model allows an impossible outcome—such as selling stock you do not own—Runledger displays a dedicated **Violations Detected** alert showing:

- Which rule broke (for example, *Inventory must never go negative*).
- The exact simulated time and step where it happened.
- What went wrong compared to what should have happened.
- A clickable **Trigger Event** link to inspect the exact order that caused it.

![Runledger Violations view alerting negative-inventory violations with timestamps and trigger events](docs/screenshots/07-violations-alert.png)

---

### 8. Compare Options Side by Side

Open the **Compare** tab to place Scenario A next to Scenario B. You get a plain-English comparison headline, side-by-side **Order Outcomes** and **Financial Outcome** bar charts, configured assumption differences (including **Demand timing**), and exact deltas for every metric.

![Runledger Compare view showing takeaway headline and side-by-side bar charts](docs/screenshots/08-compare-charts.png)

---

## Install Runledger as an App (Computer & Phone)

You can install Runledger so it opens in its own window and works offline:

- **Desktop (Chrome / Edge) or Android:** Click **Install** in the top bar (or the dismissible banner) and confirm.
- **iPhone or iPad (Safari):** Tap **Add to Home** in the top bar, tap Safari's **Share** icon, choose **Add to Home Screen**, and tap **Add**.

*Once installed, install prompts hide automatically.*

---

## App Notifications Explained

| Notification | What It Means |
| :--- | :--- |
| **Runledger can be installed** | Your device is ready to add Runledger as an app. |
| **Runledger installed** | Confirmation that Runledger has been added to your device. |
| **Ready for offline use** | Essential files are saved locally so the app opens without internet. |
| **You are offline** | Connection dropped, but your local work continues normally. |
| **Back online** | Your internet connection has returned. |
| **New version available** | An update is ready. Click **Refresh** when convenient, or **Later** to keep working. |

---

## Using Runledger on Mobile Devices

- **Card-list Model Builder:** Opens automatically on phones so you can tap any step to edit without pinch-zooming. You can still toggle to **Diagram** anytime.
- **Animated playback on phones:** Active step cards highlight with live counters alongside the playback bar and **Skip to Results** button.
- **Docked onboarding tour:** Guided tooltips sit neatly at the bottom with safe spacing around rounded corners and home indicators.
- **Touch-friendly dialogs:** Bottom-sheet popups and generously sized buttons across every tab.

---

## Saving, Privacy, and Backups

- **Automatic local saving:** Every edit saves automatically inside your browser. Click **Save** anytime for confirmation.
- **No accounts or cloud uploads:** Your plans and numbers stay on your device unless you choose to export them.
- **Move or back up projects:** Click **Import / Export** to save a JSON backup file or load one onto another device.

*Tip: Clearing browser site data removes locally saved projects unless you export a backup first.*
