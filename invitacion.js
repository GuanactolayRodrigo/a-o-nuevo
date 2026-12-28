const settings = window.INVITACION;
const form = document.querySelector("#rsvp");
const guest = document.querySelector("#guest");
const feedback = document.querySelector("#feedback");
const result = document.querySelector("#result");
const wheel = document.querySelector("#wheel");
const music = document.querySelector("#music");
const soundtrack = document.querySelector("#soundtrack");
const storageKey = "fiesta-2027-invitado-v1";
const buttons = form.querySelectorAll("button");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
let rotation = 0;

function setButtons(disabled) {
  buttons.forEach(button => { button.disabled = disabled; });
}

async function rpc(operation, parameters = {}) {
  const response = await fetch(new URL("/rest/v1/rpc/" + operation, settings.supabaseUrl), {
    method: "POST",
    headers: { apikey: settings.supabasePublicKey, "Content-Type": "application/json" },
    body: JSON.stringify(parameters)
  });
  if (!response.ok) throw new Error("No se pudo conectar con la invitación.");
  return response.json();
}

function showResponse(data) {
  result.hidden = !data.color;
  buttons[0].textContent = data.asiste ? "Guardar asistencia" : "Sí, girar la ruleta";
  if (data.color) {
    document.querySelector("#color").textContent = "Tu color es " + data.color;
    document.querySelector("#swatch").style.backgroundColor = data.hex;
  }
}

function launchFirework(layer, left, top, colors, delay = 0) {
  if (reducedMotion.matches) return;

  const burst = document.createElement("div");
  burst.className = "firework";
  burst.style.setProperty("--left", left + "%");
  burst.style.setProperty("--top", top + "%");
  burst.style.setProperty("--delay", delay + "ms");
  for (let index = 0; index < 36; index++) {
    const spark = document.createElement("span");
    spark.style.setProperty("--angle", index * 10 + "deg");
    spark.style.setProperty("--distance", "clamp(42px, " + (11 + Math.random() * 13) + "vw, " + (105 + Math.random() * 95) + "px)");
    spark.style.setProperty("--spark", colors[index % colors.length]);
    burst.append(spark);
  }
  layer.append(burst);
  setTimeout(() => burst.remove(), delay + 2450);
}

function welcomeFireworks() {
  const layer = document.querySelector("#fireworks");
  const toggle = document.querySelector("#fireworks-toggle");
  let timer;

  function launchWave() {
    if (document.hidden) return;
    launchFirework(layer, 16, 32, ["#ffd890", "#fff2cc"], 0);
    launchFirework(layer, 84, 36, ["#c4a1ff", "#ff86bb"], 730);
    launchFirework(layer, 23, 77, ["#a891ff", "#ffd890"], 1490);
    launchFirework(layer, 79, 77, ["#ff86bb", "#ffd890"], 2200);
  }

  function setPlaying(playing) {
    clearInterval(timer);
    timer = undefined;
    layer.replaceChildren();
    toggle.textContent = playing ? "Pausar fuegos" : "Reanudar fuegos";
    if (playing) {
      launchWave();
      timer = setInterval(launchWave, 3500);
    }
  }

  function applyMotionPreference() {
    toggle.hidden = reducedMotion.matches;
    setPlaying(!reducedMotion.matches);
  }

  toggle.addEventListener("click", () => setPlaying(timer === undefined));
  reducedMotion.addEventListener("change", applyMotionPreference);
  applyMotionPreference();
}

async function playMusic() {
  try {
    await soundtrack.play();
  } catch (error) {
    if (error.name === "NotSupportedError") music.textContent = "♫ Música no disponible";
  }
}

async function start() {
  if (settings.musicUrl) {
    soundtrack.src = settings.musicUrl;
    soundtrack.volume = 0.35;
    music.hidden = false;
    const updateMusicButton = () => {
      music.setAttribute("aria-pressed", String(!soundtrack.paused));
      music.textContent = soundtrack.paused ? "♫ Música" : "♫ Pausar música";
    };



    soundtrack.addEventListener("play", updateMusicButton);
    soundtrack.addEventListener("pause", updateMusicButton);
    music.addEventListener("click", () => {
      if (soundtrack.paused) playMusic();
      else soundtrack.pause();
    });
  }


  setButtons(true);
  if (!settings.supabaseUrl || !settings.supabasePublicKey) {
    feedback.textContent = "La confirmación estará disponible cuando se active la invitación.";
    return;
  }

  let token;
  let palette;
  try {
    token = localStorage.getItem(storageKey) || crypto.randomUUID();
    localStorage.setItem(storageKey, token);
    const data = await rpc("fiesta_estado", { p_token: token });
    palette = data.colores;
    if (palette.length) {
      wheel.style.setProperty("--wheel-colors", palette.map(({ hex }, index) =>
        hex + " " + (index * 100 / palette.length) + "% " + ((index + 1) * 100 / palette.length) + "%"
      ).join(", "));
    }
    if (data.respuesta) {
      guest.value = data.respuesta.nombre;
      showResponse(data.respuesta);
      feedback.textContent = data.respuesta.asiste ? "Tu asistencia está confirmada." : "Bueno, será para la próxima.";
    }
    if (data.cerrada) {
      feedback.textContent = "Ya cerraron las confirmaciones.";
      return;
    }
    setButtons(false);
  } catch {
    feedback.textContent = "No pudimos cargar la invitación. Volvé a abrir el enlace e intentá de nuevo.";
    return;
  }

  form.addEventListener("submit", async event => {
    event.preventDefault();
    const name = guest.value.trim();
    if (!name) {
      feedback.textContent = "Escribí tu nombre.";
      guest.focus();
      return;
    }
    setButtons(true);
    feedback.textContent = "Guardando…";
    let closed = false;
    try {
      const data = await rpc("fiesta_confirmar", {
        p_token: token, p_nombre: name, p_asiste: event.submitter?.value !== "no"
      });
      closed = data.error === "cerrada";
      if (data.error) {
        feedback.textContent = closed ? "Ya cerraron las confirmaciones." : "Se agotaron los colores disponibles.";
        return;
      }
      if (data.sorteado && palette.length) {
        const index = palette.findIndex(item => item.color === data.color);
        if (index !== -1) {
          const angle = 360 - ((index + 0.5) * 360 / palette.length);
          rotation = Math.floor(rotation / 360) * 360 + 1080 + angle;
          wheel.style.transform = "rotate(" + rotation + "deg)";
          feedback.textContent = "Girando la ruleta…";
          if (!reducedMotion.matches) {
            await new Promise(resolve => setTimeout(resolve, 1450));
          }
        }
      }
      if (data.sorteado) {
        const layer = document.querySelector("#wheel-fireworks");
        const colors = ["#ffd890", "#c4a1ff", data.hex || "#fff2cc"];
        launchFirework(layer, 19, 32, colors);
        launchFirework(layer, 82, 56, colors, 250);
      }
      showResponse(data);
      feedback.textContent = data.asiste ? "¡Asistencia confirmada!" : "Bueno, será para la próxima.";
    } catch {
      feedback.textContent = "No pudimos verificar la respuesta. Intentá de nuevo.";
    } finally {
      setButtons(closed);
    }
  });
}

const envelope = document.querySelector("#envelope");
const openInvitation = document.querySelector("#open-invitation");
const invitationContent = document.querySelectorAll(".hero, main");

envelope.hidden = false;
invitationContent.forEach(element => { element.hidden = true; });

openInvitation.addEventListener("click", () => {
  if (settings.musicUrl) playMusic();
  envelope.hidden = true;
  invitationContent.forEach(element => { element.hidden = false; });
  document.querySelector("#invitation-title").focus();
  welcomeFireworks();
}, { once: true });

start();
