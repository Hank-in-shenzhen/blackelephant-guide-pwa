(() => {
  const storageKey = "heixiang-menu-local-order-v1";
  const nav = document.querySelector(".category-nav");
  const menu = document.querySelector(".menu");
  const categories = Array.from(document.querySelectorAll(".category"));
  const footer = document.querySelector("footer");

  if (!nav || !menu || categories.length === 0) return;

  const cart = readCart();
  let activeCategory = null;
  let cartOpen = false;

  const categoryData = categories.map((section, index) => ({
    index,
    label: section.querySelector("h2")?.textContent?.trim() || `系列 ${index + 1}`,
    count: section.querySelector(".category-heading span")?.textContent?.replace(/\s/g, "") || "",
    section,
  }));

  nav.className = "order-home";
  nav.setAttribute("aria-label", "选择点单系列");
  nav.innerHTML = `
    <div class="order-home-copy">
      <p class="order-kicker">营业员本地点单</p>
      <h2>先选一个系列</h2>
      <p>选好后可直接为顾客加减商品；订单只保存在这台设备，不会上传。</p>
    </div>
    <div class="category-grid" role="list"></div>
    <div class="selection-toolbar" hidden></div>
  `;

  const grid = nav.querySelector(".category-grid");
  const toolbar = nav.querySelector(".selection-toolbar");
  grid.append(
    makeCategoryButton({ label: "全部商品", count: "146 项", index: "all", tone: "all" }),
    ...categoryData.map((category) => makeCategoryButton(category)),
  );

  categoryData.forEach((category) => prepareRows(category));

  const cartBar = document.createElement("aside");
  cartBar.className = "order-cart";
  cartBar.setAttribute("aria-live", "polite");
  cartBar.innerHTML = `
    <button class="cart-summary" type="button" aria-expanded="false">
      <span class="cart-label">本地点单</span>
      <strong class="cart-total">未选商品</strong>
      <span class="cart-action">查看订单</span>
    </button>
    <section class="cart-panel" hidden aria-label="当前订单"></section>
  `;
  footer?.before(cartBar);

  const cartSummary = cartBar.querySelector(".cart-summary");
  const cartPanel = cartBar.querySelector(".cart-panel");
  cartSummary.addEventListener("click", () => {
    cartOpen = !cartOpen;
    renderCart();
  });

  grid.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-category]");
    if (!button) return;
    setCategory(button.dataset.category);
  });

  toolbar.addEventListener("click", (event) => {
    if (event.target.closest("button[data-change-category]")) {
      nav.classList.remove("is-compact");
      grid.hidden = false;
      toolbar.hidden = true;
      nav.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  });

  menu.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-item-id]");
    if (!button) return;
    const { itemId, change } = button.dataset;
    updateQuantity(itemId, Number(change));
  });

  cartPanel.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-item-id]");
    if (!button) return;
    updateQuantity(button.dataset.itemId, Number(button.dataset.change));
  });

  setCategory(null);
  renderCart();

  function makeCategoryButton({ label, count, index, tone = "" }) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `category-card ${tone}`.trim();
    button.dataset.category = index;
    button.setAttribute("role", "listitem");
    button.innerHTML = `<span>${escapeHtml(label)}</span><small>${escapeHtml(count)}</small>`;
    return button;
  }

  function prepareRows(category) {
    const rows = Array.from(category.section.querySelectorAll("tbody tr"));
    const headRow = category.section.querySelector("thead tr");
    const orderHead = document.createElement("th");
    orderHead.scope = "col";
    orderHead.className = "order-col-head";
    orderHead.textContent = "点单";
    headRow?.append(orderHead);

    rows.forEach((row, rowIndex) => {
      const cells = row.querySelectorAll("td");
      const item = {
        id: `${category.index}-${rowIndex}`,
        category: category.label,
        name: cells[0]?.textContent?.trim() || "未命名商品",
        spec: cells[1]?.textContent?.trim() || "标准",
        unit: cells[2]?.textContent?.trim() || "份",
        price: Number((cells[3]?.textContent || "").replace(/[^\d.]/g, "")) || 0,
      };
      row.dataset.itemId = item.id;
      row.dataset.item = JSON.stringify(item);
      const orderCell = document.createElement("td");
      orderCell.className = "order-control-cell";
      orderCell.innerHTML = quantityControl(item.id, cart[item.id]?.quantity || 0);
      row.append(orderCell);
    });
  }

  function setCategory(next) {
    activeCategory = next;
    const showAll = next === "all";
    categoryData.forEach((category) => {
      const shouldShow = showAll || String(category.index) === next;
      category.section.hidden = !shouldShow;
    });

    const selectedName = showAll
      ? "全部商品"
      : categoryData.find((category) => String(category.index) === next)?.label;

    if (next === null) {
      categories.forEach((category) => { category.hidden = true; });
      nav.classList.remove("is-compact");
      grid.hidden = false;
      toolbar.hidden = true;
    } else {
      nav.classList.add("is-compact");
      grid.hidden = true;
      toolbar.hidden = false;
      toolbar.innerHTML = `<strong>当前：${escapeHtml(selectedName || "系列")}</strong><button type="button" data-change-category>切换系列</button>`;
      menu.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    nav.querySelectorAll("button[data-category]").forEach((button) => {
      button.classList.toggle("is-selected", button.dataset.category === next);
    });
  }

  function updateQuantity(itemId, change) {
    const row = document.querySelector(`tr[data-item-id="${CSS.escape(itemId)}"]`);
    const item = row?.dataset.item ? JSON.parse(row.dataset.item) : cart[itemId];
    if (!item) return;
    const nextQuantity = Math.max(0, (cart[itemId]?.quantity || 0) + change);
    if (nextQuantity === 0) {
      delete cart[itemId];
    } else {
      cart[itemId] = { ...item, quantity: nextQuantity };
    }
    saveCart();
    document.querySelectorAll(`[data-item-id="${CSS.escape(itemId)}"]`).forEach((node) => {
      const control = node.closest(".order-control-cell");
      if (control) control.innerHTML = quantityControl(itemId, nextQuantity);
    });
    renderCart();
  }

  function renderCart() {
    const lines = Object.values(cart).filter((item) => item.quantity > 0);
    const quantity = lines.reduce((total, item) => total + item.quantity, 0);
    const total = lines.reduce((sum, item) => sum + item.price * item.quantity, 0);
    cartSummary.querySelector(".cart-total").textContent = quantity ? `${quantity} 件 · ${formatPrice(total)}` : "未选商品";
    cartSummary.querySelector(".cart-action").textContent = cartOpen ? "收起订单" : "查看订单";
    cartSummary.setAttribute("aria-expanded", String(cartOpen));
    cartPanel.hidden = !cartOpen;

    if (!cartOpen) return;
    cartPanel.innerHTML = lines.length
      ? `
        <div class="cart-panel-head"><strong>当前订单</strong><span>${quantity} 件</span></div>
        <ul class="cart-lines">
          ${lines.map((item) => `
            <li>
              <div><strong>${escapeHtml(item.name)}</strong><small>${escapeHtml(item.spec)} · ${escapeHtml(item.unit)} · ${formatPrice(item.price)}</small></div>
              <div class="cart-line-actions">
                ${quantityControl(item.id, item.quantity)}
                <b>${formatPrice(item.price * item.quantity)}</b>
              </div>
            </li>
          `).join("")}
        </ul>
        <div class="cart-grand-total"><span>合计</span><strong>${formatPrice(total)}</strong></div>
      `
      : `<div class="cart-empty">还没有加入商品。选择一个系列后，点击“+”开始点单。</div>`;
  }

  function quantityControl(itemId, quantity) {
    return `
      <div class="quantity-control" aria-label="调整数量">
        <button type="button" data-item-id="${itemId}" data-change="-1" aria-label="减少数量">−</button>
        <output aria-label="当前数量">${quantity}</output>
        <button type="button" data-item-id="${itemId}" data-change="1" aria-label="增加数量">+</button>
      </div>
    `;
  }

  function readCart() {
    try {
      return JSON.parse(localStorage.getItem(storageKey) || "{}");
    } catch {
      return {};
    }
  }

  function saveCart() {
    localStorage.setItem(storageKey, JSON.stringify(cart));
  }

  function formatPrice(value) {
    return `¥${Number(value).toFixed(Number.isInteger(value) ? 0 : 1)}`;
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }
})();
