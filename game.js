const canvas = document.querySelector("#game-canvas");
const context = canvas?.getContext("2d");

if (!canvas || !context) {
  throw new Error("Farm Tactician requires a browser with Canvas 2D support.");
}

function drawPlaceholder() {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

  canvas.width = Math.round(width * pixelRatio);
  canvas.height = Math.round(height * pixelRatio);
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

  context.fillStyle = "#17251b";
  context.fillRect(0, 0, width, height);

  const titleSize = Math.max(28, Math.min(48, width * 0.06));
  context.textAlign = "center";
  context.fillStyle = "#f5f0d7";
  context.font = `700 ${titleSize}px system-ui, sans-serif`;
  context.fillText("Farm Tactician", width / 2, height * 0.32);

  context.fillStyle = "#b9d389";
  context.font = "18px system-ui, sans-serif";
  context.fillText("Canvas scene placeholder", width / 2, height * 0.32 + 38);

  const tileSize = Math.min(54, width * 0.08, height * 0.1);
  const gap = 8;
  const columns = 5;
  const rows = 2;
  const fieldWidth = columns * tileSize + (columns - 1) * gap;
  const fieldHeight = rows * tileSize + (rows - 1) * gap;
  const left = (width - fieldWidth) / 2;
  const top = height * 0.53;

  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const x = left + column * (tileSize + gap);
      const y = top + row * (tileSize + gap);
      context.fillStyle = (row + column) % 2 === 0 ? "#725334" : "#80613b";
      context.fillRect(x, y, tileSize, tileSize);
      context.strokeStyle = "#a88754";
      context.strokeRect(x + 0.5, y + 0.5, tileSize - 1, tileSize - 1);
    }
  }
}

window.addEventListener("resize", drawPlaceholder);
drawPlaceholder();