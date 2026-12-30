# Runledger

**Test how your business behaves before you spend real money.**

Runledger is a simple, visual planning tool for business owners, founders, and aspiring entrepreneurs. You can map out how orders move through your business, try different "what-if" situations, catch problems like accidentally selling stock you do not have, and compare options side by side.

There is **no sign-up**, **no login**, and **no internet connection required** after your first visit. All of your projects stay privately on your own computer or phone.

> **Important note:** Runledger helps you explore possibilities based on the numbers you enter. It is a decision-support tool—not a guaranteed prediction of real-world sales or profits.

![Runledger landing page showing live simulation preview cards and starting inventory slider](docs/screenshots/01-landing-page.png)

---

## Who This Tool Is For

Use Runledger when you want to answer practical questions such as:

- *"If 100 customers order and I only have 20 items in stock, how many sales do I miss?"*
- *"What happens if my team can only pack 10 orders per hour during a busy launch?"*
- *"How much does a 5% payment failure rate hurt my total revenue and margin?"*
- *"Could a policy mistake let my business promise items that are out of stock?"*

---

## Quick Walkthrough (5 Steps)

### 1. Start from the Home Page

When you open Runledger, you can explore a live preview immediately. Try sliding **Starting stock** to watch fulfilled orders, missed orders, and net margin update in real time.

Click **Open Workspace** to begin working on your own plan, or switch between the built-in examples (**Online Store**, **Violation Test**, and **High Capacity**).

---

### 2. Map Out Your Business (Model Builder)

Inside the **Model Builder** tab, connect the basic steps of your business:

- **Demand Source** — how many orders arrive and over how many hours.
- **Inventory Resource** — how much stock you start with and whether overselling is allowed.
- **Order Processor** — how many orders your team or system can handle each hour.
- **Payment Outcome** — the chance that a customer payment fails.
- **Cost & Revenue Ledger** — your product price, product cost, fees, and fixed costs.

Click any step to change its name or numbers in the right-hand panel. You can also turn safety rules on or off under the **Rules** and **Invariants** tabs.

*On a phone or small screen, swipe left or right across the diagram to see all connected steps.*

![Runledger Model Builder showing five connected business components and the right-hand properties panel](docs/screenshots/02-model-builder.png)

---

### 3. Try Different "What-If" Cases (Scenario & Run)

Open the **Scenario & Run** tab to experiment safely without losing your original plan:

- Click **Duplicate** to make a copy before changing any numbers.
- Adjust stock, demand, processing speed, payment failure rate, price, or cost.
- Change the **Random seed** to test different lucky or unlucky streaks—or keep the same seed to reproduce the exact same result later.
- Choose how to run your test:
  - **Run Simulation** — finishes instantly and jumps to your results.
  - **Start Step-by-Step Session** — lets you pause, resume, or advance a few orders at a time.
  - **Run 20 Seeded Repeats** — tests the same setup 20 times to show typical highs and lows.

![Runledger Scenario and Run screen with editable assumptions, scenario list, and run buttons](docs/screenshots/03-scenario-setup.png)

---

### 4. Read Your Results

The **Results** tab shows a clear summary calculated directly from your simulation:

- **Fulfilled, rejected, and failed orders** alongside your remaining stock.
- **Gross revenue, total cost, and net margin.**
- **Hourly charts** showing when demand peaks and when stock runs out.
- **Event History** listing every simulated order in exact order, with search, filters, and a spreadsheet export button.

![Runledger Results summary displaying order totals, revenue, net margin, hourly order bars, and inventory chart](docs/screenshots/04-results-summary.png)

---

### 5. Catch Broken Rules Early (Violations)

Sometimes a business model works on paper but allows an impossible outcome—such as selling more units than you actually own.

When a safety rule is broken, Runledger highlights a dedicated **Violations Detected** alert box showing:

- **Which rule broke** (for example, *Inventory must never go negative*).
- **Exact simulated time and step** where the mistake began.
- **What went wrong** compared to what should have happened.
- A clickable **Trigger Event** link to inspect the exact order that caused the issue.

![Runledger Violations view alerting 75 negative-inventory violations with exact timestamps and trigger events](docs/screenshots/05-violations-alert.png)

---

### 6. Compare Options Side by Side

Use the **Compare** tab to place Scenario A next to Scenario B. You can see every difference in fulfilled orders, missed sales, revenue, margin, and rule violations clearly—making it easier to decide whether buying extra stock or increasing capacity is worth the cost.

---

## Install Runledger as an App (Computer & Phone)

You can install Runledger so it opens in its own app window and works offline, just like a regular app.

### On Desktop (Chrome or Edge) or Android

1. Look for the **Install** button in the top bar or the banner just below the header.
2. Click **Install** (or **Install app**).
3. Confirm when your browser asks if you want to add Runledger.

### On iPhone or iPad (Safari)

1. Tap **Add to Home** in the top bar (or **How to add** on the banner) to see quick instructions.
2. Tap the **Share** button in Safari.
3. Scroll down and choose **Add to Home Screen**, then tap **Add**.

*If you dismiss the top banner, it stays out of your way—you can still install anytime using the button in the top bar. Once installed, the install options hide automatically.*

---

## App Notifications Explained

Runledger displays quiet, easy-to-read notices to keep you informed without interrupting your work or asking for intrusive device permissions:

| Notification | What It Means |
| :--- | :--- |
| **Runledger can be installed** | Your device is ready to add Runledger as an app. |
| **Runledger installed** | Confirmation that Runledger has been added to your device. |
| **Ready for offline use** | Runledger has saved what it needs so you can open it without internet. |
| **You are offline** | Your connection dropped, but Runledger keeps working using your local data. |
| **Back online** | Your internet connection has returned. |
| **New version available** | An updated version is ready. Click **Refresh** whenever you are done editing, or **Later** to keep working without losing your place. |

---

## Using Runledger on Mobile Devices

Runledger adapts to phones and tablets so you can review plans on the go:

- Touch-friendly buttons and bottom-sheet popups sized for comfortable tapping.
- Compact tab bar to switch easily between **Builder**, **Scenario**, **Results**, and **Compare**.
- Side-to-side scrolling on the **Model Builder** diagram and wide comparison tables so nothing gets cut off.
- Safe spacing around rounded corners and bottom home bars when launched as an installed app.

---

## Saving, Privacy, and Backups

- **Automatic local saving:** Your projects are saved automatically inside your browser whenever you make changes. You can also tap **Save** anytime for confirmation.
- **No accounts or cloud storage:** Nobody else can see your models or numbers unless you choose to share a backup file.
- **Back up or move devices:** Click **Import / Export** to save a project file to your device, or load a saved file on another computer or phone.

*Tip: Because projects live in your browser, clearing your browser's site data will remove saved projects unless you export a backup first.*

---

## Helpful Tips

- **Start small:** Change one number at a time so you can clearly see what caused the result to improve or worsen.
- **Keep the same random seed when comparing:** That way both scenarios face the same payment failures and order timing, making comparisons fair.
- **Try breaking your model on purpose:** Open the **Violation Test** example to see how quickly Runledger spots overselling mistakes.
