/** Example architecture: Digital Consumer Loan Origination (BUSINESS_PROCESS domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Digital Consumer Loan Origination", { theme: "blueprint" }, (diag) => {
    let applicant!: Shape;
    let kyc_aml!: Shape;
    let credit_score!: Shape;
    let rule_engine!: Shape;
    let esign!: Shape;
    let ach_wire!: Shape;
    const g_1 = diag.group("Customer Portal", () => {
      applicant = diag.add(new Shape("applicant", "Loan Applicant", { icon: "user", credit: "Consumer Retail" })) as Shape;
    });

    const g_2 = diag.group("Underwriting Core", () => {
      kyc_aml = diag.add(new Shape("kyc_aml", "Identity Verification (KYC)", { icon: "shield", api: "Socure / Persona" })) as Shape;
      credit_score = diag.add(new Shape("credit_score", "Credit Bureau Pull", { icon: "analytics", bureau: "FICO 8 Pull" })) as Shape;
      credit_score.below(kyc_aml, { margin: 30 });
      rule_engine = diag.add(new Shape("rule_engine", "Automated Decision Engine", { icon: "decision", dti: "Max 40% Debt-to-Income" })) as Shape;
      rule_engine.below(credit_score, { margin: 30 });
    });

    const g_3 = diag.group("Contract Stage", () => {
      esign = diag.add(new Shape("esign", "DocuSign Digital Promissory Note", { icon: "document", signature: "Cryptographic E-Sign" })) as Shape;
    });

    const g_4 = diag.group("Disbursement", () => {
      ach_wire = diag.add(new Shape("ach_wire", "Core Banking ACH Disbursement", { icon: "storage", rail: "Same-Day ACH" })) as Shape;
    });

    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });
    g_4.rightOf(g_3, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("Submit Application", { style: "solid" }).connect(applicant, kyc_aml);
    diag.edge("Verify Identity", { style: "solid" }).connect(kyc_aml, credit_score);
    diag.edge("Feed Credit Data", { style: "solid" }).connect(credit_score, rule_engine);
    diag.edge("Generate Approved Terms", { style: "solid" }).connect(rule_engine, esign);
    diag.edge("Executed Signature", { style: "solid" }).connect(esign, ach_wire);
    diag.edge("Fund Account", { style: "dashed" }).connect(ach_wire, applicant);
  });
}

runIfMain(import.meta.url, diagram);
