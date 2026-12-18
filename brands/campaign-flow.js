const canvas = document.querySelector(".campaign-route");
const context = canvas.getContext("2d");
const flow = canvas.parentElement;
const stops = [...flow.querySelectorAll(".campaign-stop")];
const labels = [...flow.querySelectorAll(".campaign-step")];

function sampleCurve(start, firstControl, secondControl, end) {
  const points = [];
  for (let step = 0; step <= 48; step++) {
    const t = step / 48;
    const u = 1 - t;
    points.push({
      x: u ** 3 * start.x + 3 * u ** 2 * t * firstControl.x + 3 * u * t ** 2 * secondControl.x + t ** 3 * end.x,
      y: u ** 3 * start.y + 3 * u ** 2 * t * firstControl.y + 3 * u * t ** 2 * secondControl.y + t ** 3 * end.y,
    });
  }
  return points;
}

function connectStops(start, end, labelBottom, labelLines) {
  const direction = Math.sign(end.x - start.x);
  const gutter = direction > 0
    ? Math.min(...labelLines.map((line) => line.left)) - start.x
    : start.x - Math.max(...labelLines.map((line) => line.right));
  const span = Math.abs(end.x - start.x);
  const bendOffset = Math.min(span * 0.19, gutter + 8);
  const bend = {
    x: start.x + direction * bendOffset,
    y: labelBottom + 18,
  };
  const across = {
    x: bend.x + (end.x - bend.x) * 0.29,
    y: bend.y + (end.y - bend.y) * 0.48,
  };
  // Align the handles at the bend so both curves share the same tangent.
  const join = 0.72 * (bend.x - start.x) / (across.x - bend.x);
  const approaching = {
    x: bend.x - (across.x - bend.x) * join,
    y: bend.y - (across.y - bend.y) * join,
  };
  // Use matching handles through each stop, with a slight bow toward the edge.
  const handleX = direction * Math.min(start.x, end.x) * 0.76;
  const handleY = Math.min(66, span * 0.18);
  return [
    ...sampleCurve(start, { x: start.x - handleX, y: start.y + handleY }, approaching, bend),
    ...sampleCurve(bend, across, { x: end.x - handleX, y: end.y - handleY }, end).slice(1),
  ];
}

function paintCurve(points, textLines) {
  const left = [];
  const right = [];
  const first = points[0];
  const last = points.at(-1);

  for (let index = 0; index < points.length; index++) {
    const { x, y } = points[index];
    const previous = points[Math.max(0, index - 1)];
    const next = points[Math.min(points.length - 1, index + 1)];
    const dx = next.x - previous.x;
    const dy = next.y - previous.y;
    const length = Math.hypot(dx, dy);
    const clearance = textLines.reduce((nearest, line) => Math.min(nearest, Math.hypot(
      Math.max(line.left - x, x - line.right, 0),
      Math.max(line.top - y, y - line.bottom, 0),
    )), Infinity);
    const room = Math.max(0, Math.min(1, (clearance - 8) / 42, (y - first.y) / 26, (last.y - y) / 26));
    const radius = Math.min(0.45 + 1.55 * room ** 2 * (3 - 2 * room), Math.max(0, (clearance - 4) / 2));
    const offsetX = dy / length * radius;
    const offsetY = -dx / length * radius;
    left.push([x + offsetX, y + offsetY]);
    right.push([x - offsetX, y - offsetY]);
  }

  context.beginPath();
  context.moveTo(...left[0]);
  for (const point of left.slice(1).concat(right.reverse())) context.lineTo(...point);
  context.closePath();
  context.fill();
}

function draw() {
  const bounds = flow.getBoundingClientRect();
  if (!bounds.width || !bounds.height) return;

  const scale = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(bounds.width * scale);
  canvas.height = Math.round(bounds.height * scale);
  context.setTransform(canvas.width / bounds.width, 0, 0, canvas.height / bounds.height, 0, 0);
  context.fillStyle = getComputedStyle(canvas).color;

  const positions = stops.map((stop) => {
    const rect = stop.getBoundingClientRect();
    return { x: rect.left + rect.width / 2 - bounds.left, y: rect.top + rect.height / 2 - bounds.top };
  });
  const text = document.createRange();
  const linesByLabel = labels.map((label) => [...label.children].flatMap((element) => {
    text.selectNodeContents(element);
    return Array.from(text.getClientRects(), (rect) => ({
      left: rect.left - bounds.left,
      right: rect.right - bounds.left,
      top: rect.top - bounds.top,
      bottom: rect.bottom - bounds.top,
    }));
  }));
  const textLines = linesByLabel.flat();

  for (let index = 0; index < positions.length - 1; index++) {
    const labelBottom = labels[index].getBoundingClientRect().bottom - bounds.top;
    const curve = connectStops(positions[index], positions[index + 1], labelBottom, linesByLabel[index]);
    paintCurve(curve, textLines);
  }
}

if (context) {
  const resize = new ResizeObserver(draw);
  resize.observe(flow);
  for (const label of labels) resize.observe(label);
  document.fonts.ready.then(draw);
}
