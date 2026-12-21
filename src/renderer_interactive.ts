/**
 * The pan, zoom, search and minimap overlay of an interactive SVG.
 *
 * Kept apart from the drawing passes in `renderer_svg`: nothing here depends on
 * the diagram's content, only on the theme and the canvas size.
 */
import { pyFormatFixed, pyRepr, pyStr } from "./py/format.js";
import type { Theme } from "./theme.js";

/**
 * Ids the overlay gives its own elements. Its markup, stylesheet and script all
 * name them, so they are written once here and renamed together (see
 * {@link InteractiveOverlay.overlayIds}) when a node or group has the same id.
 */
export const OVERLAY_IDS: readonly string[] = [
  "diagram-content",
  "svg-pan-zoom-controls",
  "diagram-search-input",
  "btn-zoom-in",
  "btn-zoom-out",
  "btn-zoom-reset",
  "svg-minimap",
  "minimap-viewport",
];

const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\-]/g, "\\$&");
const OVERLAY_ID = new RegExp("(?<![\\w-])(" + OVERLAY_IDS.map(escapeRe).join("|") + ")(?![\\w-])", "g");

/** A canvas size as Python's `int(w) if float(w).is_integer() else w` prints it. */
function sizeText(v: number): string {
  return Number.isInteger(v) ? pyStr(v, false) : pyRepr(v);
}

/** Styles, controls, minimap and script for `Diagram(interactive=True)`. */
export abstract class InteractiveOverlay {
  abstract readonly theme: Theme;
  /** An id for one of the renderer's own definitions (filter, marker, clip). */
  abstract defId(name: string, suffixes?: readonly string[]): string;
  abstract contrastColor(hexColor: unknown): string;

  /**
   * `text` with each overlay id swapped for one the diagram does not use.
   *
   * The script finds the controls with `getElementById` and the stylesheet
   * with `#id`; a node of the same name would be found instead. Overlay
   * text holds nothing from the diagram, so renaming by name is safe, and it
   * is returned untouched when there is no clash.
   */
  overlayIds(text: string): string {
    return text.replace(OVERLAY_ID, (m) => this.defId(m));
  }

  renderInteractiveStyles(): string {
    const t = this.theme;
    const contrast = this.contrastColor(t.accent);
    return this.overlayIds(
      "    <style>\n" +
        "      .diagram-interactive { cursor: grab; user-select: none; }\n" +
        "      .diagram-interactive:active { cursor: grabbing; }\n" +
        "      .group-header { cursor: pointer; }\n" +
        "      .group-header:hover text { opacity: 0.8; }\n" +
        `      .group-toggle { font-size: 12px; fill: ${t.accent}; user-select: none; }\n` +
        "      .hud-btn { cursor: pointer; }\n" +
        "      .hud-btn rect { transition: fill 0.15s; }\n" +
        `      .hud-btn:hover rect { fill: ${t.accent}; }\n` +
        `      .hud-btn:hover text { fill: ${contrast}; }\n` +
        "      #diagram-search-input {\n" +
        "        box-sizing: border-box; width: 100%; height: 100%;\n" +
        `        background: ${t.background}; color: ${t.text};\n` +
        `        border: 1px solid ${t.nodeStroke}; border-radius: 4px;\n` +
        `        padding: 0 6px; font-family: ${t.fontFamily}; font-size: 11px;\n` +
        "        outline: none;\n" +
        "      }\n" +
        `      #diagram-search-input:focus { border-color: ${t.accent}; }\n` +
        `      #diagram-search-input::placeholder { color: ${t.subtext}; opacity: 0.7; }\n` +
        "      .diagram-node, .diagram-edge, .diagram-group { transition: opacity 0.2s ease-in-out; }\n" +
        "      #svg-minimap { cursor: pointer; user-select: none; }\n" +
        "      #minimap-viewport { cursor: grab; }\n" +
        "      #minimap-viewport:active { cursor: grabbing; }\n" +
        "    </style>",
    );
  }

  renderInteractiveControls(width: number, height: number): string[] {
    void height;
    const t = this.theme;
    const ctrlW = 228.0;
    const ctrlH = 30.0;
    const ctrlX = width - ctrlW - 16.0;
    const ctrlY = 16.0;
    const lines = [
      `  <g id="svg-pan-zoom-controls" transform="translate(${pyRepr(ctrlX)}, ${pyRepr(ctrlY)})">`,
      `    <rect x="0" y="0" width="${pyRepr(ctrlW)}" height="${pyRepr(ctrlH)}" rx="6" ` +
        `fill="${t.nodeFill}" stroke="${t.nodeStroke}" stroke-width="1.5" filter="url(#${this.defId("shadow")})"/>`,
      '    <foreignObject x="4" y="3" width="126" height="24">',
      `      <input xmlns="http://www.w3.org/1999/xhtml" id="diagram-search-input" type="text" ` +
        `placeholder="Search..." autocomplete="off" spellcheck="false" />`,
      "    </foreignObject>",
      '    <g id="btn-zoom-in" class="hud-btn">' +
        `<rect x="134" y="3" width="26" height="24" rx="4" fill="${t.background}" />` +
        `<text x="147" y="19" text-anchor="middle" fill="${t.text}" font-family="${t.fontFamily}" font-size="16" font-weight="bold">+</text>` +
        "<title>Zoom In</title></g>",
      '    <g id="btn-zoom-out" class="hud-btn">' +
        `<rect x="165" y="3" width="26" height="24" rx="4" fill="${t.background}" />` +
        `<text x="178" y="18" text-anchor="middle" fill="${t.text}" font-family="${t.fontFamily}" font-size="16" font-weight="bold">\u2212</text>` +
        "<title>Zoom Out</title></g>",
      '    <g id="btn-zoom-reset" class="hud-btn">' +
        `<rect x="196" y="3" width="26" height="24" rx="4" fill="${t.background}" />` +
        `<text x="209" y="18" text-anchor="middle" fill="${t.text}" font-family="${t.fontFamily}" font-size="13" font-weight="bold">\u27F2</text>` +
        "<title>Reset View</title></g>",
      "  </g>",
    ];
    return lines.map((line) => this.overlayIds(line));
  }

  renderInteractiveMinimap(width: number, height: number): string[] {
    const t = this.theme;
    const mmW = 160.0;
    const mmH = 100.0;
    const mmX = width - mmW - 16.0;
    const mmY = height - mmH - 16.0;
    const innerW = mmW - 8.0;
    const innerH = mmH - 8.0;
    const mmS = Math.min(innerW / width, innerH / height);
    const mmOffX = 4.0 + (innerW - width * mmS) / 2.0;
    const mmOffY = 4.0 + (innerH - height * mmS) / 2.0;
    const initVpW = width * mmS;
    const initVpH = height * mmS;
    const lines = [
      `  <g id="svg-minimap" transform="translate(${pyRepr(mmX)}, ${pyRepr(mmY)})">`,
      `    <rect class="minimap-bg" x="0" y="0" width="${pyRepr(mmW)}" height="${pyRepr(mmH)}" rx="6" ` +
        `fill="${t.nodeFill}" stroke="${t.nodeStroke}" stroke-width="1.5" ` +
        `filter="url(#${this.defId("shadow")})" opacity="0.95"/>`,
      `    <g clip-path="url(#${this.defId("minimap-clip")})">`,
      `      <g transform="translate(${pyFormatFixed(mmOffX, 2)}, ${pyFormatFixed(mmOffY, 2)}) scale(${pyFormatFixed(mmS, 6)})" opacity="0.65" pointer-events="none">`,
      '        <use href="#diagram-content" />',
      "      </g>",
      "    </g>",
      `    <rect id="minimap-viewport" x="${pyFormatFixed(mmOffX, 2)}" y="${pyFormatFixed(mmOffY, 2)}" width="${pyFormatFixed(initVpW, 2)}" height="${pyFormatFixed(initVpH, 2)}" rx="2" ` +
        `fill="${t.accent}" fill-opacity="0.18" stroke="${t.accent}" stroke-width="1.5" style="cursor: move;" />`,
      "  </g>",
    ];
    return lines.map((line) => this.overlayIds(line));
  }

  renderInteractiveScript(width: number, height: number): string[] {
    const wVal = sizeText(width);
    const hVal = sizeText(height);
    const ctrlW = 228.0;
    const ctrlX = width - ctrlW - 16.0;
    const ctrlY = 16.0;

    const mmW = 160.0;
    const mmH = 100.0;
    const mmX = width - mmW - 16.0;
    const mmY = height - mmH - 16.0;
    const innerW = mmW - 8.0;
    const innerH = mmH - 8.0;
    const mmS = Math.min(innerW / width, innerH / height);
    const mmOffX = 4.0 + (innerW - width * mmS) / 2.0;
    const mmOffY = 4.0 + (innerH - height * mmS) / 2.0;

    const js = `

(function() {
  var svg = document.currentScript ? document.currentScript.closest('svg') : document.querySelector('svg');
  if (!svg) return;

  var vbAttr = svg.getAttribute('viewBox') || '0 0 ${wVal} ${hVal}';
  var parts = vbAttr.split(/[\\s,]+/).map(Number);
  var orig = { x: parts[0], y: parts[1], w: parts[2], h: parts[3] };
  var vb = { x: orig.x, y: orig.y, w: orig.w, h: orig.h };
  var updateMinimapViewport = null;

  function updateViewBox() {
    svg.setAttribute('viewBox', vb.x + ' ' + vb.y + ' ' + vb.w + ' ' + vb.h);
    var scale = vb.w / orig.w;
    var ctrl = document.getElementById('svg-pan-zoom-controls');
    if (ctrl) {
      var cx = vb.x + vb.w - (orig.w - ${pyRepr(ctrlX)}) * scale;
      var cy = vb.y + ${pyRepr(ctrlY)} * scale;
      ctrl.setAttribute('transform', 'translate(' + cx + ',' + cy + ') scale(' + scale + ')');
    }
    var minimap = document.getElementById('svg-minimap');
    if (minimap) {
      var mx = vb.x + vb.w - (orig.w - ${pyRepr(mmX)}) * scale;
      var my = vb.y + vb.h - (orig.h - ${pyRepr(mmY)}) * scale;
      minimap.setAttribute('transform', 'translate(' + mx + ',' + my + ') scale(' + scale + ')');
      if (typeof updateMinimapViewport === 'function') {
        updateMinimapViewport();
      }
    }
  }

  var isPanning = false;
  var startX = 0, startY = 0;

  svg.addEventListener('mousedown', function(e) {
    if (e.target.closest('#svg-pan-zoom-controls') || e.target.closest('#svg-minimap') || e.target.closest('.group-header')) return;
    if (e.button !== 0) return;
    isPanning = true;
    startX = e.clientX;
    startY = e.clientY;
  });

  window.addEventListener('mousemove', function(e) {
    if (!isPanning) return;
    var rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    var dx = (e.clientX - startX) * (vb.w / rect.width);
    var dy = (e.clientY - startY) * (vb.h / rect.height);
    vb.x -= dx;
    vb.y -= dy;
    startX = e.clientX;
    startY = e.clientY;
    updateViewBox();
  });

  window.addEventListener('mouseup', function() {
    isPanning = false;
  });

  function zoomAt(factor, clientX, clientY) {
    var rect = svg.getBoundingClientRect();
    var mouseX = clientX !== undefined && rect.width ? (clientX - rect.left) / rect.width : 0.5;
    var mouseY = clientY !== undefined && rect.height ? (clientY - rect.top) / rect.height : 0.5;
    var newW = vb.w * factor;
    var newH = vb.h * factor;
    if (newW < orig.w * 0.05 || newW > orig.w * 20.0) return;
    vb.x += (vb.w - newW) * mouseX;
    vb.y += (vb.h - newH) * mouseY;
    vb.w = newW;
    vb.h = newH;
    updateViewBox();
  }

  svg.addEventListener('wheel', function(e) {
    e.preventDefault();
    var factor = e.deltaY > 0 ? 1.15 : 0.85;
    zoomAt(factor, e.clientX, e.clientY);
  }, { passive: false });

  var btnIn = document.getElementById('btn-zoom-in');
  if (btnIn) btnIn.addEventListener('click', function(e) {
    e.stopPropagation();
    zoomAt(0.8);
  });

  var btnOut = document.getElementById('btn-zoom-out');
  if (btnOut) btnOut.addEventListener('click', function(e) {
    e.stopPropagation();
    zoomAt(1.25);
  });

  var btnReset = document.getElementById('btn-zoom-reset');
  if (btnReset) btnReset.addEventListener('click', function(e) {
    e.stopPropagation();
    vb.x = orig.x; vb.y = orig.y; vb.w = orig.w; vb.h = orig.h;
    updateViewBox();
  });

  var searchInput = document.getElementById('diagram-search-input');
  if (searchInput) {
    function applySearch(query) {
      var q = (query || '').trim().toLowerCase();
      var nodes = svg.querySelectorAll('.diagram-node');
      var edges = svg.querySelectorAll('.diagram-edge');
      var groups = svg.querySelectorAll('.diagram-group');

      if (!q) {
        nodes.forEach(function(n) { n.style.opacity = ''; });
        edges.forEach(function(e) { e.style.opacity = ''; });
        groups.forEach(function(g) { g.style.opacity = ''; });
        return;
      }

      var matchedNodeIds = {};
      nodes.forEach(function(n) {
        var id = (n.getAttribute('data-node-id') || n.id || '').toLowerCase();
        var label = (n.getAttribute('data-label') || '').toLowerCase();
        if (id.indexOf(q) !== -1 || label.indexOf(q) !== -1) {
          n.style.opacity = '1';
          matchedNodeIds[n.getAttribute('data-node-id') || n.id] = true;
        } else {
          n.style.opacity = '0.2';
        }
      });

      edges.forEach(function(e) {
        var src = e.getAttribute('data-source-id');
        var tgt = e.getAttribute('data-target-id');
        if ((src && matchedNodeIds[src]) || (tgt && matchedNodeIds[tgt])) {
          e.style.opacity = '1';
        } else {
          e.style.opacity = '0.15';
        }
      });

      groups.forEach(function(g) {
        var gId = g.getAttribute('data-group-id') || g.id;
        var gLabel = (g.getAttribute('data-label') || '').toLowerCase();
        var hasMatch = (gId.toLowerCase().indexOf(q) !== -1) || (gLabel.indexOf(q) !== -1);
        if (!hasMatch) {
          var children = g.querySelectorAll('.diagram-node');
          for (var i = 0; i < children.length; i++) {
            var cId = children[i].getAttribute('data-node-id') || children[i].id;
            if (matchedNodeIds[cId]) {
              hasMatch = true;
              break;
            }
          }
        }
        g.style.opacity = hasMatch ? '1' : '0.25';
      });
    }

    searchInput.addEventListener('input', function() {
      applySearch(this.value);
    });

    searchInput.addEventListener('keydown', function(e) {
      if (e.key === 'Escape') {
        this.value = '';
        applySearch('');
        this.blur();
      }
      e.stopPropagation();
    });

    searchInput.addEventListener('mousedown', function(e) {
      e.stopPropagation();
    });
    searchInput.addEventListener('click', function(e) {
      e.stopPropagation();
    });
  }

  var minimap = document.getElementById('svg-minimap');
  var minimapVp = document.getElementById('minimap-viewport');
  if (minimap && minimapVp) {
    var mmS = ${pyFormatFixed(mmS, 6)};
    var mmOffX = ${pyFormatFixed(mmOffX, 2)};
    var mmOffY = ${pyFormatFixed(mmOffY, 2)};
    var isMinimapDragging = false;

    updateMinimapViewport = function() {
      var vx = mmOffX + vb.x * mmS;
      var vy = mmOffY + vb.y * mmS;
      var vw = vb.w * mmS;
      var vh = vb.h * mmS;
      minimapVp.setAttribute('x', vx);
      minimapVp.setAttribute('y', vy);
      minimapVp.setAttribute('width', vw);
      minimapVp.setAttribute('height', vh);
    };

    function centerFromMinimap(evt) {
      var mRect = minimap.getBoundingClientRect();
      if (!mRect.width || !mRect.height) return;
      var scale = vb.w / orig.w;
      var clickX = (evt.clientX - mRect.left) / scale;
      var clickY = (evt.clientY - mRect.top) / scale;

      var diagTargetX = (clickX - mmOffX) / mmS;
      var diagTargetY = (clickY - mmOffY) / mmS;

      vb.x = diagTargetX - vb.w / 2;
      vb.y = diagTargetY - vb.h / 2;
      updateViewBox();
    }

    minimap.addEventListener('mousedown', function(e) {
      if (e.button !== 0) return;
      e.stopPropagation();
      isMinimapDragging = true;
      centerFromMinimap(e);
    });

    window.addEventListener('mousemove', function(e) {
      if (isMinimapDragging) {
        centerFromMinimap(e);
      }
    });

    window.addEventListener('mouseup', function() {
      isMinimapDragging = false;
    });

    updateMinimapViewport();
  }

  var groupHeaders = svg.querySelectorAll('.group-header');
  groupHeaders.forEach(function(header) {
    header.addEventListener('click', function(e) {
      e.stopPropagation();
      var groupId = header.getAttribute('data-group-id');
      var groupG = document.getElementById(groupId);
      if (!groupG) return;
      var isCollapsed = groupG.getAttribute('data-collapsed') === 'true';
      var newCollapsed = !isCollapsed;
      groupG.setAttribute('data-collapsed', newCollapsed ? 'true' : 'false');

      var toggle = groupG.querySelector('.group-toggle');
      if (toggle) toggle.textContent = newCollapsed ? '▶' : '▼';

      var rect = groupG.querySelector('.group-box');
      if (rect) {
        var origH = parseFloat(groupG.getAttribute('data-orig-height') || rect.getAttribute('height'));
        var headerH = parseFloat(groupG.getAttribute('data-header-height') || '35');
        rect.setAttribute('height', newCollapsed ? headerH : origH);
      }

      function setVisibility(gId, hide) {
        var directChildren = svg.querySelectorAll('[data-parent-group=\"' + gId + '\"]');
        directChildren.forEach(function(child) {
          child.style.display = hide ? 'none' : '';
          if (child.classList.contains('diagram-group')) {
            var childGId = child.getAttribute('data-group-id') || child.id;
            var childCollapsed = child.getAttribute('data-collapsed') === 'true';
            if (!hide && childCollapsed) {
              setVisibility(childGId, true);
            } else {
              setVisibility(childGId, hide);
            }
          }
        });
        var edges = svg.querySelectorAll('[data-source-group=\"' + gId + '\"], [data-target-group=\"' + gId + '\"]');
        edges.forEach(function(edge) {
          edge.style.display = hide ? 'none' : '';
        });
      }

      setVisibility(groupId, newCollapsed);
    });
  });
})();
`;
    return [
      '  <script type="text/javascript"><![CDATA[',
      this.overlayIds(js.trim()),
      "  ]]></script>",
    ];
  }
}
