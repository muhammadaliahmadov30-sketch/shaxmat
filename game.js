// Oddiy o'yin: o'yinchi (ko'k kvadrat) yulduzni (sariq doira) tutadi
const canvas = document.getElementById("oyin")
const ctx = canvas.getContext("2d")
const oyinchi = { x: 40, y: 40, o: 24, tezlik: 4 }
const yulduz = { x: 300, y: 200, r: 10 }
const bosilgan = {}

addEventListener("keydown", (e) => (bosilgan[e.key] = true))
addEventListener("keyup", (e) => (bosilgan[e.key] = false))

function yangiYulduz() {
  yulduz.x = 20 + Math.random() * (canvas.width - 40)
  yulduz.y = 20 + Math.random() * (canvas.height - 40)
}

function qadam() {
  if (bosilgan.ArrowLeft) oyinchi.x -= oyinchi.tezlik
  if (bosilgan.ArrowRight) oyinchi.x += oyinchi.tezlik
  if (bosilgan.ArrowUp) oyinchi.y -= oyinchi.tezlik
  if (bosilgan.ArrowDown) oyinchi.y += oyinchi.tezlik
  // Tutdimi?
  const dx = oyinchi.x + oyinchi.o / 2 - yulduz.x
  const dy = oyinchi.y + oyinchi.o / 2 - yulduz.y
  if (Math.hypot(dx, dy) < oyinchi.o / 2 + yulduz.r) yangiYulduz()

  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = "#4c8dff"
  ctx.fillRect(oyinchi.x, oyinchi.y, oyinchi.o, oyinchi.o)
  ctx.fillStyle = "#f2c94c"
  ctx.beginPath()
  ctx.arc(yulduz.x, yulduz.y, yulduz.r, 0, Math.PI * 2)
  ctx.fill()
  requestAnimationFrame(qadam)
}
qadam()
