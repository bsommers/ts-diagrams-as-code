/** Example architecture: Modern Developer Terminal Toolchain (COMPUTER domain). */
import { Diagram } from "../../src/diagram.js";
import { Group } from "../../src/groups.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Modern Developer Terminal Toolchain", { theme: "nord" }, (diag) => {
    let g1!: Group, g2!: Group, g3!: Group;
    let terminal!: Shape, tmux!: Shape, neovim!: Shape, gitDaemon!: Shape, dockerSock!: Shape, localDb!: Shape;
    g1 = diag.group("User Shell", () => {
      terminal = diag.add(new Shape("terminal", "GPU Accelerated Terminal", { icon: "terminal", emulator: "Alacritty / WezTerm" })) as Shape;
      tmux = diag.add(new Shape("tmux", "Tmux Session Multiplexer", { icon: "workflow", panes: "Dev / Logs / Build" })) as Shape;
      tmux.below(terminal, { margin: 30 });
    });
    g2 = diag.group("Developer Tools", () => {
      neovim = diag.add(new Shape("neovim", "Neovim IDE Engine", { icon: "document", lsp: "Pyright / Rust-Analyzer" })) as Shape;
      gitDaemon = diag.add(new Shape("git_daemon", "Git Version Control", { icon: "shield", signing: "SSH Key Signed" })) as Shape;
      gitDaemon.below(neovim, { margin: 30 });
    });
    g3 = diag.group("Runtime Environment", () => {
      dockerSock = diag.add(new Shape("docker_sock", "Docker Daemon Socket", { icon: "container", socket: "/var/run/docker.sock" })) as Shape;
      localDb = diag.add(new Shape("local_db", "Local PostgreSQL Container", { icon: "database", port: "5432" })) as Shape;
      localDb.below(dockerSock, { margin: 30 });
    });

    // Position starting group
    g1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g2.rightOf(g1, { margin: 80 });
    g3.rightOf(g2, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("Launch Terminal", { style: "solid" }).connect(terminal, tmux);
    diag.edge("Active Pane", { style: "solid" }).connect(tmux, neovim);
    diag.edge("Git Blame / Commit", { style: "dashed" }).connect(neovim, gitDaemon);
    diag.edge("Test Containers", { style: "dashed" }).connect(neovim, dockerSock);
    diag.edge("Spin Up DB", { style: "solid" }).connect(dockerSock, localDb);
  });
}

runIfMain(import.meta.url, diagram);
