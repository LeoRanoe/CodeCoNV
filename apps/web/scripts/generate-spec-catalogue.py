"""Generate lib/forms/spec-catalogue.ts from the client's developer specification workbook.

Usage: python scripts/generate-spec-catalogue.py <path to Construction_Project_App_Developer_Specification_v5_0.xlsx>

Every dropdown value in the app's forms comes from this file, so the lists stay exactly as the
client wrote them. Re-run after the client sends a new workbook and review the diff.
"""
import json
import re
import sys

import openpyxl

wb = openpyxl.load_workbook(sys.argv[1], data_only=True)


def rows(sheet):
    out = {}
    for r in wb[sheet].iter_rows(values_only=True):
        if r and r[0] is not None and str(r[0]).strip().isdigit():
            out.setdefault(int(str(r[0]).strip()), []).append(r)
        elif r and r[0] is not None and re.fullmatch(r"\d+\.\d+", str(r[0]).strip()):
            # v5.0 inserted rows such as 4.1 (Weather) and 12.1 (Finding type); they are looked up as "4.1".
            out.setdefault(str(r[0]).strip(), []).append(r)
    return out


def cell(sheet, order, col=4, nth=0):
    return str(rows(sheet)[order][nth][col] or "")


# Stored values keep the spelling records already carry. "Other – specify" was stored with the
# workbook's en dash (17 Technical Instructions options); every other dash is stored as a hyphen.
STABLE_VALUES = {"Other - specify": "Other – specify"}


def clean(text):
    value = re.sub(r"\s+", " ", text.replace("–", "-")).strip()
    return STABLE_VALUES.get(value, value)


def flat(text):
    items = []
    for line in text.splitlines():
        line = line.strip()
        if line.startswith("•"):
            items.append(clean(line[1:]))
    return items


def grouped(text):
    groups, current = {}, None
    for raw in text.splitlines():
        line = raw.strip()
        if not line:
            continue
        if line.startswith("•"):
            body = clean(line[1:])
            name, _, description = body.partition(" — ")
            groups[current].append({"value": name.strip(), "description": description.strip()})
        elif line.endswith(":"):
            current = clean(line[:-1])
            groups[current] = []
    return groups


def slash(text):
    return [clean(part) for part in text.split(" / ")]


catalogue = {}
catalogue["workDisciplines"] = flat(cell("Works Ongoing", 5))

guide = {}
for r in list(wb["Activity Detail Guide"].iter_rows(values_only=True))[1:]:
    # v5.0 has a title and an explanation row above the header; only rows with an activity are data.
    if not r[0] or not r[1] or clean(r[0]) == "Work discipline":
        continue
    guide.setdefault(clean(r[0]), []).append({
        "value": clean(r[1]),
        "description": clean(r[2] or ""),
        "completionOptions": flat(r[3] or ""),
        "prompts": flat(r[4] or ""),
        # Column H (v5.0): the Works Ongoing options "What exactly is being worked on?" (Works Ongoing row 16).
        "ongoingOptions": flat(r[7] or ""),
    })
catalogue["activities"] = guide

catalogue["shifts"] = flat(cell("Works Ongoing", 4))
catalogue["units"] = flat(cell("Works Ongoing", 11))
catalogue["progressStatuses"] = flat(cell("Works Ongoing", 12))
catalogue["workBlockers"] = slash(cell("Works Ongoing", 19))
catalogue["completionInspectionStatuses"] = flat(cell("Works Completed", 11))

catalogue["weatherConditions"] = flat(cell("Works Ongoing", "4.1"))

catalogue["photoPurposes"] = flat(cell("Photos", 3))
catalogue["photoCategories"] = grouped(cell("Photos", 4))

catalogue["delayCauseTypes"] = flat(cell("Project Delay Report", 7))
catalogue["delayCauseCategories"] = grouped(cell("Project Delay Report", 8))
catalogue["responsibleParties"] = flat(cell("Project Delay Report", 10))
catalogue["durationUnits"] = flat(cell("Project Delay Report", 12))
catalogue["criticalPathImpacts"] = flat(cell("Project Delay Report", 13))
catalogue["recordStatuses"] = flat(cell("Project Delay Report", 19))

catalogue["issueTypes"] = flat(cell("Issue", 4))
catalogue["issueCategories"] = grouped(cell("Issue", 5))
catalogue["priorities"] = flat(cell("Issue", 10))
catalogue["impactTypes"] = flat(cell("Issue", 11))

catalogue["hseTypes"] = flat(cell("HSE", 4))
catalogue["hseCategories"] = grouped(cell("HSE", 5))
catalogue["potentialConsequences"] = flat(cell("HSE", 10))
catalogue["riskLikelihoods"] = flat(cell("HSE", 11))
catalogue["riskSeverities"] = flat(cell("HSE", 12))
# HSE Incident row 21 (v5.0): its own Level 1-5 scale, from the "Risk & Severity Scales" sheet.
catalogue["incidentSeverities"] = [clean(str(r[1])) for r in wb["Risk & Severity Scales"].iter_rows(values_only=True) if r[0] == "Incident severity" and r[1]]

catalogue["materialGroups"] = flat(cell("Materials Delivery", 7))
catalogue["materialCategories"] = grouped(cell("Materials Delivery", 8))
catalogue["deliveryUnits"] = flat(cell("Materials Delivery", 12))
catalogue["deliveryStatuses"] = flat(cell("Materials Delivery", 13))
catalogue["arrivalConditions"] = flat(cell("Materials Delivery", 14))
catalogue["deliveryInspectionResults"] = flat(cell("Materials Delivery", 15))
catalogue["deliveryDiscrepancies"] = flat(cell("Materials Delivery", 17))

catalogue["inspectionTypes"] = flat(cell("Inspections", 4))
catalogue["inspectionCategories"] = grouped(cell("Inspections", 5))
catalogue["inspectionResults"] = flat(cell("Inspections", 11))
catalogue["inspectionFindingTypes"] = flat(cell("Inspections", "12.1"))

catalogue["instructionTypes"] = flat(cell("Technical Instructions", 4))
ti_categories = {}
for group, items in grouped(cell("Technical Instructions", 6)).items():
    ti_categories[group] = items
# The TI category cell lists bare subjects (no " — description"); grouped() keeps them as values.
catalogue["instructionCategories"] = ti_categories
catalogue["instructionReasons"] = slash(cell("Technical Instructions", 10))

catalogue["changeTypes"] = flat(cell("Change Order", 4))
catalogue["changeCategories"] = grouped(cell("Change Order", 5))
catalogue["changeApprovalStatuses"] = flat(cell("Change Order", 16))
# Change Order row 14 (v5.0): its own time units, Calendar Days / Working Days only.
catalogue["changeTimeUnits"] = flat(cell("Change Order", 14))
catalogue["instructionToProceed"] = flat(cell("Change Order", 18))

catalogue["ncrTypes"] = flat(cell("NCR", 4))
catalogue["ncrCategories"] = grouped(cell("NCR", 5))
catalogue["ncrDetectedDuring"] = flat(cell("NCR", 11))
catalogue["ncrSeverities"] = ["Minor", "Major", "Critical"]
# v5.0 numbers the containment row 14 (v2 had the typo "1"); keep reading the typo row if an older workbook is given.
containment_order, containment_nth = (14, 0) if 14 in rows("NCR") else (1, 1)
catalogue["ncrContainment"] = [clean(line) for line in cell("NCR", containment_order, nth=containment_nth).splitlines() if line.strip()]
catalogue["ncrDispositions"] = flat(cell("NCR", 15))
catalogue["rootCauseCategories"] = flat(cell("NCR", 16))
catalogue["verificationResults"] = flat(cell("NCR", 21))

catalogue["lessonPhases"] = flat(cell("Lessons Learned", 4))
catalogue["lessonCategories"] = grouped(cell("Lessons Learned", 5))
catalogue["lessonApplicability"] = flat(cell("Lessons Learned", 13))
catalogue["lessonReviewStatuses"] = flat(cell("Lessons Learned", 17))

catalogue["agreementSources"] = flat(cell("Agreements Made", 4))
catalogue["agreementTypes"] = flat(cell("Agreements Made", 5))
catalogue["agreementCategories"] = grouped(cell("Agreements Made", 6))

catalogue["incidentTypes"] = flat(cell("HSE Incident Registration", 5))
catalogue["incidentCategories"] = grouped(cell("HSE Incident Registration", 6))
catalogue["injuryClassifications"] = flat(cell("HSE Incident Registration", 11))
catalogue["injuryNatures"] = flat(cell("HSE Incident Registration", 12))
catalogue["bodyParts"] = flat(cell("HSE Incident Registration", 13))
catalogue["environmentalImpacts"] = flat(cell("HSE Incident Registration", 14))
catalogue["propertyDamage"] = flat(cell("HSE Incident Registration", 15))
catalogue["notificationStates"] = ["Not Required", "Pending", "Notified"]
catalogue["investigationRequired"] = flat(cell("HSE Incident Registration", 20))

shared = {}
for r in wb["Shared Dropdown Lists"].iter_rows(values_only=True):
    if r and r[0] and r[1] and str(r[1]).strip().startswith("•"):
        shared[clean(r[0])] = flat(str(r[1]))
# v5.0 removed the attendance and competency lists with the Workforce fields they served.
catalogue["sharedUnits"] = shared["Unit"]

for key, value in catalogue.items():
    assert value, f"empty list: {key}"

lines = [
    "// Generated by scripts/generate-spec-catalogue.py from the client's developer specification",
    "// workbook (v5.0). Do not edit by hand: change the workbook and run the script again.",
    "",
    "export type SpecOption = { value: string; description: string };",
    "export type SpecActivity = SpecOption & { completionOptions: string[]; prompts: string[]; ongoingOptions: string[] };",
    "",
]
for key, value in catalogue.items():
    if key == "activities":
        kind = "Record<string, SpecActivity[]>"
    elif isinstance(value, dict):
        kind = "Record<string, SpecOption[]>"
    else:
        kind = "string[]"
    lines.append(f"export const {key}: {kind} = {json.dumps(value, ensure_ascii=False, indent=2)};")
    lines.append("")

with open("lib/forms/spec-catalogue.ts", "w", encoding="utf-8", newline="\n") as handle:
    handle.write("\n".join(lines))
print({key: len(value) for key, value in catalogue.items()})
