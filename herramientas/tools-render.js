"use strict";

/* Catálogo único, con búsqueda local y destacados definidos en tools-data.js. */
function renderTools(lang = "es", query = "") {
  const grid = document.getElementById("toolsGrid");
  const featured = document.getElementById("featuredTool");
  if (!grid || !featured) return;
  grid.replaceChildren();
  featured.replaceChildren();
  const pick = (o, name) => o[name + (lang === "en" ? "En" : "Es")] || "";
  const normalize = v => String(v).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const tokens = normalize(query).trim().split(/\s+/).filter(Boolean);
  const matches = (group, tool) => {
    const corpus = normalize([group.categoryEs, group.categoryEn, tool.titleEs, tool.titleEn, tool.descriptionEs || "", tool.descriptionEn || ""].join(" "));
    return tokens.every(token => corpus.includes(token));
  };
  function analytics(link, tool) {
    if (tool.analyticsTool) link.dataset.analyticsTool = tool.analyticsTool;
    if (tool.analyticsEvent) link.dataset.analyticsEvent = tool.analyticsEvent;
    return link;
  }
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  };
  let count = 0;
  SITE_TOOLS.forEach(group => {
    const visible = group.tools.filter(tool => matches(group, tool));
    count += visible.length;
    for (const tool of visible.filter(tool => tool.featured)) {
      const card = el("article", "featured-card");
      const content = el("div", "feature-content");
      const meta = el("div", "feature-meta");
      meta.append(el("span", "feature-category", pick(group, "category")));
      const status = pick(tool, "status");
      if (status) meta.append(el("span", "feature-status", status));
      content.append(meta, el("h3", "", pick(tool, "title")));
      if (pick(tool, "description")) content.append(el("p", "", pick(tool, "description")));
      const link = analytics(el("a", "button feature-action", pick(tool, "action") || pick(tool, "title")), tool);
      link.href = tool.url;
      link.setAttribute("aria-label", `${pick(tool,"action")}: ${pick(tool,"title")}`);
      const arrow = el("span", "", "→");
      arrow.setAttribute("aria-hidden", "true");
      link.append(arrow);
      card.append(content, link);
      featured.append(card);
    }
    const normal = visible.filter(tool => !tool.featured);
    if (!normal.length) return;
    const card = el("article", "tool-group");
    const title = el("div", "tool-title");
    const marker = el("span", "tool-marker " + group.iconClass);
    marker.setAttribute("aria-hidden", "true");
    title.append(marker, el("h3", "", pick(group, "category")));
    const list = el("div", "tool-list");
    normal.forEach(tool => {
      const link = analytics(el("a", "tool-link"), tool);
      link.href = tool.url;
      const arrow = el("span", "tool-arrow", "›");
      arrow.setAttribute("aria-hidden", "true");
      link.append(el("span", "", pick(tool, "title")), arrow);
      list.append(link);
    });
    card.append(title, list);
    grid.append(card);
  });
  document.getElementById("noTools").hidden = count !== 0;
  document.getElementById("toolResults").textContent = lang === "en" ? `${count} tools found` : `${count} herramientas encontradas`;
}
