/** Example architecture: Corporate Employee Onboarding Lifecycle (BUSINESS_PROCESS domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Corporate Employee Onboarding Lifecycle", { theme: "monochrome" }, (diag) => {
    let candidate!: Shape;
    let hr_intake!: Shape;
    let it_provision!: Shape;
    let iam_setup!: Shape;
    let badge_access!: Shape;
    let payroll!: Shape;
    const g_1 = diag.group("Talent Acquisition", () => {
      candidate = diag.add(new Shape("candidate", "New Hire Employee", { icon: "user", role: "Software Engineer" })) as Shape;
    });

    const g_2 = diag.group("Human Resources", () => {
      hr_intake = diag.add(new Shape("hr_intake", "HR Workday System", { icon: "document", record: "Employee ID Creation" })) as Shape;
    });

    const g_3 = diag.group("IT Operations", () => {
      it_provision = diag.add(new Shape("it_provision", "IT Asset Provisioning", { icon: "laptop", device: "MacBook Pro + YubiKey" })) as Shape;
      iam_setup = diag.add(new Shape("iam_setup", "Okta Identity & Groups", { icon: "shield", rbac: "Engineering Team Role" })) as Shape;
      iam_setup.below(it_provision, { margin: 30 });
    });

    const g_4 = diag.group("Physical Security", () => {
      badge_access = diag.add(new Shape("badge_access", "Facilities Physical Badge", { icon: "sensor", zones: "HQ Access Granted" })) as Shape;
    });

    const g_5 = diag.group("Finance & Payroll", () => {
      payroll = diag.add(new Shape("payroll", "ADP Payroll Enrolment", { icon: "storage", direct_deposit: "Active" })) as Shape;
    });

    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });
    g_4.rightOf(g_3, { margin: 80 });
    g_5.rightOf(g_4, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("Signed Offer Letter", { style: "solid" }).connect(candidate, hr_intake);
    diag.edge("Trigger Equipment Dispatch", { style: "solid" }).connect(hr_intake, it_provision);
    diag.edge("Create Cloud Account", { style: "solid" }).connect(hr_intake, iam_setup);
    diag.edge("Issue Security Card", { style: "solid" }).connect(hr_intake, badge_access);
    diag.edge("Enroll Benefits", { style: "solid" }).connect(hr_intake, payroll);
    diag.edge("Deliver Workstation", { style: "dashed" }).connect(it_provision, candidate);
  });
}

runIfMain(import.meta.url, diagram);
