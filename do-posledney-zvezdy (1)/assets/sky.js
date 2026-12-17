"use strict";

window.createOrionMap = function createOrionMap(canvas) {
  const {field, stars} = window.ORION_DATA;
  const starByHip = new Map(stars.filter(star => star[0]).map(star => [star[0], star]));
  const figure = [
    [26207, 27989], [26207, 25336], [27989, 26727], [25336, 25930],
    [25930, 24436], [26727, 27366], [24436, 27366],
    [26727, 26311], [26311, 25930],
  ];
  const ctx = canvas.getContext("2d");
  let scene = null;

  function position(star, square) {
    const [, ra, dec] = star;
    return [
      square.x + square.size * (field.raMax - ra) / (field.raMax - field.raMin),
      square.y + square.size * (field.decMax - dec) / (field.decMax - field.decMin),
    ];
  }

  function drawGuides(square, hero) {
    const centerX = square.x + square.size / 2;
    const centerY = square.y + square.size / 2;
    ctx.lineWidth = 1;
    ctx.strokeStyle = hero ? "#ccc2fa37" : "#ccc2fa26";
    for (const fraction of [.24, .38, .49]) {
      ctx.beginPath();
      ctx.arc(centerX, centerY, square.size * fraction, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(square.x, centerY);
    ctx.lineTo(square.x + square.size, centerY);
    ctx.moveTo(centerX, square.y);
    ctx.lineTo(centerX, square.y + square.size);
    ctx.stroke();

    ctx.strokeStyle = "#d4cdf596";
    ctx.beginPath();
    for (const [from, to] of figure) {
      const first = starByHip.get(from);
      const second = starByHip.get(to);
      if (first && second) {
        ctx.moveTo(...position(first, square));
        ctx.lineTo(...position(second, square));
      }
    }
    ctx.stroke();
    ctx.textAlign = "center";
    ctx.fillStyle = "#c5bed6";
    ctx.font = "10px system-ui, sans-serif";
    ctx.fillText("СЕВЕР", centerX, square.y - 7);
  }

  function starTint(colorIndex) {
    if (colorIndex !== null && colorIndex > 1.15) return [255, 201, 168];
    if (colorIndex !== null && colorIndex < 0.18) return [192, 216, 255];
    return [236, 229, 251];
  }

  function drawStar(star, square, hero) {
    const [, , , mag, color, name] = star;
    const [x, y] = position(star, square);
    const [r, g, b] = starTint(color);
    const strength = Math.max(0, 1 - mag / 7.7);
    const radius = .61 + 2.85 * Math.pow(strength, 2.7);
    if (mag <= 4.5) {
      const edge = radius + 3 + strength * (hero ? 20 : 13);
      const light = ctx.createRadialGradient(x, y, 0, x, y, edge);
      light.addColorStop(0, "rgba(" + r + "," + g + "," + b + "," + (.22 + strength * .44) + ")");
      light.addColorStop(.24, "rgba(" + r + "," + g + "," + b + "," + (.08 + strength * .18) + ")");
      light.addColorStop(1, "rgba(" + r + "," + g + "," + b + ",0)");
      ctx.fillStyle = light;
      ctx.fillRect(x - edge, y - edge, edge * 2, edge * 2);
    }
    ctx.fillStyle = "rgba(" + r + "," + g + "," + b + "," + (.49 + strength * .50) + ")";
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    if (hero && mag <= 1.1) {
      const length = 4 + strength * 5;
      ctx.strokeStyle = "rgba(" + r + "," + g + "," + b + ",.64)";
      ctx.lineWidth = .6;
      ctx.beginPath();
      ctx.moveTo(x - length, y);
      ctx.lineTo(x + length, y);
      ctx.moveTo(x, y - length);
      ctx.lineTo(x, y + length);
      ctx.stroke();
    }
    if (hero && (name === "Ригель" || name === "Бетельгейзе")) {
      ctx.font = "11px system-ui, sans-serif";
      ctx.textAlign = name === "Ригель" ? "left" : "right";
      ctx.fillStyle = "#d9cfe5";
      ctx.fillText(name, x + (name === "Ригель" ? 11 : -11), y + 3);
    }
  }

  function render() {
    if (!scene) return;
    const {width, height} = canvas.getBoundingClientRect();
    if (!width || !height) return;
    const scale = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    const size = Math.min(width - 22, height - 61) * (scene.hero ? .99 : .94);
    const square = {size, x: (width - size) / 2, y: (height - size) / 2};
    const centerX = width / 2;
    const centerY = height / 2;

    if (!scene.hero) {
      const stages = [
        [0, width * scene.fraction, scene.left, "#3a2938", "#14111b"],
        [width * scene.fraction, width, scene.right, "#272a43", "#0c0e18"],
      ];
      for (const [start, end, , centre, corner] of stages) {
        const glow = ctx.createRadialGradient(centerX, centerY, 0, centerX, centerY, width * .64);
        glow.addColorStop(0, centre);
        glow.addColorStop(1, corner);
        ctx.fillStyle = glow;
        ctx.fillRect(start, 0, end - start, height);
      }
    }

    if (scene.guides) drawGuides(square, scene.hero);

    if (scene.hero) {
      for (const star of stars) if (star[3] <= scene.right) drawStar(star, square, true);
      return;
    }
    const cut = width * scene.fraction;
    for (const [start, end, limit] of [[0, cut, scene.left], [cut, width, scene.right]]) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(start, 0, end - start, height);
      ctx.clip();
      for (const star of stars) if (star[3] <= limit) drawStar(star, square, false);
      ctx.restore();
    }
  }

  new ResizeObserver(render).observe(canvas);
  return function draw(nextScene) {
    scene = nextScene;
    render();
  };
};
