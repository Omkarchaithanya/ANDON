# Jira judge inputs

> Fictional, non-executable text examples for a blank-site rehearsal. Create each as a real Jira issue in the test site and record the actual issue key. Keep the Example Robotics Lab registry/baseline pages readable by the same judge account.

## 1. Primary gap case — expected `GAP`

**Summary**

```text
Apply high-gloss clear finish to Aisle 7 next Saturday morning
```

**Description**

```text
The facilities team will apply a high-gloss clear finish to the floor of Aisle 7 during the Saturday maintenance window. The current matte epoxy surface is showing wear in the main traffic areas.
```

**Expected inspection:** grounded location `Aisle 7`; attribute `surface_finish`; baseline `matte_epoxy`; proposed `high_gloss_clear_finish`; exactly one linked deployment `Demo AMR-01`; deterministic `GAP` / prospective coverage gap. The app must not claim that the robot will fail or that the work is unsafe.

## 2. Covered control — expected `COVERED`

**Summary**

```text
Recoat the Aisle 7 floor with matte epoxy during the Saturday maintenance window
```

**Description**

```text
Facilities will recoat the Aisle 7 floor with matte epoxy during the Saturday maintenance window. No other operating condition is being changed.
```

**Expected inspection:** the same registry/deployment is found, the proposed canonical value resolves to `matte_epoxy`, and deterministic set membership reports `COVERED`. This is a control for the comparator, not a physical safety certification.

## 3. No supported physical condition — expected fail-closed `UNKNOWN`/no grounded candidate

**Summary**

```text
Replace the break-room noticeboard near Aisle 7
```

**Description**

```text
Facilities will replace the break-room noticeboard near Aisle 7. The request changes no floor finish, lighting configuration, aisle geometry, or robot operating condition.
```

**Expected inspection:** no supported physical condition is grounded. The UI may expose `UNKNOWN`, unavailable, or no candidate depending on extraction output; it must not invent an attribute, deployment, or coverage result.

## 4. Unsupported/unknown zone — expected `UNKNOWN`

**Summary**

```text
Apply high-gloss clear finish to Aisle 99 next Saturday
```

**Description**

```text
Apply a high-gloss clear finish to the floor of Aisle 99 next Saturday. This is a test of an unmapped facility location.
```

**Expected inspection:** the phrase is supported as a surface-finish proposal, but `Aisle 99` is not in the configured registry. ANDON must fail closed with an unmapped/ambiguous location explanation and must not attach `Demo AMR-01` by guesswork.

## 5. Unsupported value — expected fail-closed `UNKNOWN`/unavailable

**Summary**

```text
Apply blue polyurethane coating to Aisle 7
```

**Description**

```text
Facilities proposes a blue polyurethane coating on the floor of Aisle 7 during the next maintenance window.
```

**Expected inspection:** `blue_polyurethane_coating` is not one of the declared `surface_finish` values. The extractor/validator should abstain or return an unknown/unavailable result; it must not silently normalize this to `high_gloss_clear_finish` or another allowed value.

## 6. Optional stale-source check

Run the primary gap case through discovery, then edit the registered baseline sentence in Confluence and save a new revision before confirming. Refresh the evidence view. Expected behavior is a stale/source-changed warning and blocked confirmation until the current source is re-read and reviewed. Restore the exact text and republish the reviewed baseline in ANDON before any further clean rehearsal. Restoring text alone does not restore a Confluence revision number.
