import re

with open('apps/extension/src/content.ts', 'r', encoding='utf-8') as f:
    ts = f.read()

drag_logic = """
    // Add dragging capability
    let isDragging = false;
    let currentX = 0;
    let currentY = 0;
    let initialX = 0;
    let initialY = 0;
    let xOffset = 0;
    let yOffset = 0;

    container.addEventListener("mousedown", (e) => {
      // Don't drag if clicking a button or input
      if ((e.target as HTMLElement).closest('button, input, a')) return;
      initialX = e.clientX - xOffset;
      initialY = e.clientY - yOffset;
      isDragging = true;
      container.style.cursor = 'grabbing';
    });

    window.addEventListener("mouseup", () => {
      if (!isDragging) return;
      initialX = currentX;
      initialY = currentY;
      isDragging = false;
      if (container) container.style.cursor = 'default';
    });

    window.addEventListener("mousemove", (e) => {
      if (isDragging && container) {
        e.preventDefault();
        currentX = e.clientX - initialX;
        currentY = e.clientY - initialY;
        xOffset = currentX;
        yOffset = currentY;
        container.style.transform = `translate3d(${currentX}px, ${currentY}px, 0)`;
      }
    });
"""

ts = ts.replace('document.body.appendChild(container);', drag_logic + '\n    document.body.appendChild(container);')

with open('apps/extension/src/content.ts', 'w', encoding='utf-8') as f:
    f.write(ts)
