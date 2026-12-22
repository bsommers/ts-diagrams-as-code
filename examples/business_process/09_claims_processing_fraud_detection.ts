/** Example architecture: Insurance Claims Processing & AI Fraud Scoring (BUSINESS_PROCESS domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Insurance Claims Processing & AI Fraud Scoring", { theme: "emerald" }, (diag) => {
    let claimant!: Shape;
    let ocr_docs!: Shape;
    let fraud_ai!: Shape;
    let siu_review!: Shape;
    let adjuster!: Shape;
    let payment!: Shape;
    const g_1 = diag.group("First Notice of Loss", () => {
      claimant = diag.add(new Shape("claimant", "Policyholder Claimant", { icon: "user", type: "Auto Accident Claim" })) as Shape;
    });

    const g_2 = diag.group("Claim Intake", () => {
      ocr_docs = diag.add(new Shape("ocr_docs", "OCR Document Processing", { icon: "document", engine: "AWS Textract" })) as Shape;
    });

    const g_3 = diag.group("Risk Analysis", () => {
      fraud_ai = diag.add(new Shape("fraud_ai", "AI Fraud Probability Scoring", { icon: "brain", model: "XGBoost Anomaly Model" })) as Shape;
      siu_review = diag.add(new Shape("siu_review", "Special Investigation Unit (SIU)", { icon: "shield", action: "Manual Forensic Audit" })) as Shape;
      siu_review.below(fraud_ai, { margin: 30 });
    });

    const g_4 = diag.group("Settlement", () => {
      adjuster = diag.add(new Shape("adjuster", "Claims Adjuster Settlement", { icon: "user", authority: "Authorized Settlement" })) as Shape;
      payment = diag.add(new Shape("payment", "Direct Bank Claim Reimbursement", { icon: "storage", rail: "Instant Push-to-Card" })) as Shape;
      payment.below(adjuster, { margin: 30 });
    });

    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });
    g_4.rightOf(g_3, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("Upload Police Report & Photos", { style: "solid" }).connect(claimant, ocr_docs);
    diag.edge("Structured Claim Features", { style: "solid" }).connect(ocr_docs, fraud_ai);
    diag.edge("High Risk Anomaly Flag (>0.85)", { style: "dashed" }).connect(fraud_ai, siu_review);
    diag.edge("Normal Risk Clearance (<0.20)", { style: "solid" }).connect(fraud_ai, adjuster);
    diag.edge("Cleared Post Investigation", { style: "dashed" }).connect(siu_review, adjuster);
    diag.edge("Approve Settlement Amount", { style: "solid" }).connect(adjuster, payment);
    diag.edge("Disburse Funds", { style: "solid" }).connect(payment, claimant);
  });
}

runIfMain(import.meta.url, diagram);
