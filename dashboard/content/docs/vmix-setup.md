---
title: Set up vMix
description: Connect MakeChurchEazy to vMix, open the vMix Dock, and show verses, lyrics and lower thirds over your cameras.
nav: Set up vMix
group: Set up
order: 2
updated: December 2026
---

With vMix, you control MakeChurchEazy from the **vMix Dock**: a narrow window that sits beside vMix and stays on top until you unpin it. Your verses, lyrics and lower thirds appear over your cameras.

## 1. Turn on the Web Controller in vMix

In vMix, open **Settings → Web Controller** and tick **Enable**. Note the port shown there (usually `8088`).

## 2. Open the vMix Dock

Choose **Set up vMix** in MakeChurchEazy, either during first-time setup or on the dashboard. You can also choose **Open vMix Dock** at any time.

## On the Free plan: add the link yourself

The app doesn't control vMix on the Free plan. The Dock shows these steps:

1. **Copy your link.** Choose **Copy link** in the Dock.
2. **Add it to vMix.** Click **Add Input**, then **Web Browser**. Paste the link, set the size to **1920 × 1080** and click **OK**.
3. **Put it over your cameras.** Under the new input, click the overlay number the Dock shows. Your cameras stay visible until you show something.
4. **Click a verse in the Dock.** It should appear in vMix.

## On Basic and Growth: the app sets up vMix

1. **Check the connection.** The **Host** is `127.0.0.1` when vMix is on the same computer, or the other computer's IP address. The port is the one from step 1.
2. **Choose the Output** (see below) and the **Overlay** channel.
3. **Press Set up vMix.** The app adds its inputs to vMix for you.

You can change these later in **Settings → vMix**.

## Choose the output

| Output | What it does | What it shows |
| --- | --- | --- |
| **vMix titles** (usual choice) | Fills vMix titles, using MakeChurchEazy's title or your own | Verses, songs and names. Lower-third graphics play on a second input, **MCE Graphics**. |
| **Full themes** (Web Browser input) | Shows your MakeChurchEazy themes exactly as designed. Uses more CPU. | Everything above, plus media, countdowns and tickers |

> [!IMPORTANT] Media, countdowns and tickers
> To show these in vMix on Basic or Growth, choose **Full themes**. vMix titles can't draw them.

## What needs OBS

Multi-view and switching scenes automatically when a countdown ends work only with OBS. In vMix, switch inputs yourself.

## If vMix isn't found

- Check that vMix is open and the Web Controller is enabled.
- Check the port matches **Settings → Web Controller** in vMix.
- If vMix is on another computer, both must be on the same network.
