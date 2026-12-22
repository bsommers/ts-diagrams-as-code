/** Example architecture: Enterprise IAM Federation & SSO Pipeline (CYBERSECURITY domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Enterprise IAM Federation & SSO Pipeline", { theme: "monochrome" }, (diag) => {
    let user_node!: Shape, fido_mfa!: Shape;
    const g_1 = diag.group("User Principal", () => {
      user_node = diag.add(new Shape("user_node", "Corporate User", { icon: "user", browser: "Chrome / Edge" })) as Shape;
      fido_mfa = diag.add(new Shape("fido_mfa", "Hardware Security Key", { icon: "mobile", standard: "FIDO2 / WebAuthn" })) as Shape;
      fido_mfa.below(user_node, { margin: 30 });

    });
    let idp_cloud!: Shape, directory!: Shape;
    const g_2 = diag.group("Identity Provider Tier", () => {
      idp_cloud = diag.add(new Shape("idp_cloud", "Cloud IdP (Okta/Entra)", { icon: "key", standards: "SAML 2.0 & OIDC" })) as Shape;
      directory = diag.add(new Shape("directory", "Enterprise LDAP/AD", { icon: "database", sync: "SCIM Provisioning" })) as Shape;
      directory.below(idp_cloud, { margin: 30 });

    });
    let saas_app!: Shape, portal_app!: Shape;
    const g_3 = diag.group("Service Providers", () => {
      saas_app = diag.add(new Shape("saas_app", "SaaS Business App", { icon: "cloud", auth: "SAML Assertion" })) as Shape;
      portal_app = diag.add(new Shape("portal_app", "Internal Microservice", { icon: "server", auth: "OAuth2 / OIDC JWT" })) as Shape;
      portal_app.below(saas_app, { margin: 30 });

    });
    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 90 });
    g_3.rightOf(g_2, { margin: 90 });


    // Establish inter-element connections with protocol annotations
    diag.edge("SSO Login Request", { style: "solid" }).connect(user_node, idp_cloud);
    diag.edge("Challenge MFA", { style: "solid" }).connect(idp_cloud, fido_mfa);
    diag.edge("FIDO Attestation", { style: "solid" }).connect(fido_mfa, idp_cloud);
    diag.edge("Verify Group Membership", { style: "solid" }).connect(idp_cloud, directory);
    diag.edge("SAML Assertion Post", { style: "solid" }).connect(idp_cloud, saas_app);
    diag.edge("ID Token / PKCE", { style: "solid" }).connect(idp_cloud, portal_app);
  });
}

runIfMain(import.meta.url, diagram);
