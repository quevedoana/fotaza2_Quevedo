
const inputImagenes = document.getElementById("imagenes");
const preview = document.getElementById("preview");
const container = document.getElementById("imagenesContainer");
const licenciasContainer = document.getElementById("licenciasContainer");
const formPublicacion = document.getElementById("formPublicacion");

const MAX_ANCHO = 700;
const CALIDAD = 0.5;
const MAX_IMAGENES = 10;
const MAX_MARCA_AGUA = 200;

let procesandoImagenes = false;

if (inputImagenes && preview && container && licenciasContainer) {
  inputImagenes.addEventListener("change", async (e) => {
    const archivos = Array.from(e.target.files || []);

    preview.innerHTML = "";
    container.innerHTML = "";
    licenciasContainer.innerHTML = "";

    if (archivos.length > MAX_IMAGENES) {
      alert(`Podés seleccionar un máximo de ${MAX_IMAGENES} imágenes.`);
      inputImagenes.value = "";
      return;
    }

    procesandoImagenes = true;

    try {
      for (const archivo of archivos) {
        if (!archivo.type.startsWith("image/")) {
          alert(`El archivo ${archivo.name} no es una imagen.`);
          continue;
        }

        try {
          const base64 = await procesarImagen(archivo);

          // Imagen procesada.
          const inputImagen = document.createElement("input");
          inputImagen.type = "hidden";
          inputImagen.name = "imagenesBase64";
          inputImagen.value = base64;
          container.appendChild(inputImagen);

          // Vista previa.
          const imgPreview = document.createElement("img");
          imgPreview.src = base64;
          imgPreview.alt = archivo.name;
          imgPreview.style.cssText =
            "width:80px;height:80px;object-fit:cover;border-radius:8px;";
          preview.appendChild(imgPreview);

          // Contenedor de licencia.
          const licenciaDiv = document.createElement("div");
          licenciaDiv.className = "bg-gray-700 rounded-lg p-4 space-y-3";

          const titulo = document.createElement("p");
          titulo.className = "text-white font-semibold text-sm";
          titulo.textContent = `Licencia de ${archivo.name}`;

          const label = document.createElement("label");
          label.className = "block text-gray-300 text-sm";
          label.textContent = "Elegí los derechos de esta fotografía";

          const select = document.createElement("select");
          select.name = "copyright";
          select.required = true;
          select.className =
            "w-full bg-gray-800 text-white rounded-lg px-3 py-2 border border-gray-600";

          const opcionVacia = document.createElement("option");
          opcionVacia.value = "";
          opcionVacia.textContent = "Seleccioná una licencia";
          opcionVacia.disabled = true;
          opcionVacia.selected = true;

          const opcionProtegida = document.createElement("option");
          opcionProtegida.value = "true";
          opcionProtegida.textContent = "Con derechos de autor";

          const opcionLibre = document.createElement("option");
          opcionLibre.value = "false";
          opcionLibre.textContent = "Sin derechos de autor";

          select.appendChild(opcionVacia);
          select.appendChild(opcionProtegida);
          select.appendChild(opcionLibre);

          // Campo de firma personalizada.
          const marcaContainer = document.createElement("div");
          marcaContainer.className = "space-y-1";
          marcaContainer.hidden = true;

          const marcaLabel = document.createElement("label");
          marcaLabel.className = "block text-gray-300 text-sm";
          marcaLabel.textContent = "Firma personalizada";

          const marcaInput = document.createElement("input");
          marcaInput.type = "text";
          marcaInput.name = "watermarkText";
          marcaInput.maxLength = MAX_MARCA_AGUA;
          marcaInput.placeholder = "Ej.: © Ana Quevedo";
          marcaInput.className =
            "w-full bg-gray-800 text-white rounded-lg px-3 py-2 border border-gray-600";
          marcaInput.autocomplete = "off";

          const ayudaMarca = document.createElement("p");
          ayudaMarca.className = "text-gray-400 text-xs";
          ayudaMarca.textContent =
            "Esta firma aparecerá sobre la fotografía. Máximo 200 caracteres.";

          marcaContainer.appendChild(marcaLabel);
          marcaContainer.appendChild(marcaInput);
          marcaContainer.appendChild(ayudaMarca);

          select.addEventListener("change", () => {
            const tieneCopyright = select.value === "true";

            marcaContainer.hidden = !tieneCopyright;
            marcaInput.required = tieneCopyright;

            if (!tieneCopyright) {
              marcaInput.value = "";
            }
          });

          licenciaDiv.appendChild(titulo);
          licenciaDiv.appendChild(label);
          licenciaDiv.appendChild(select);
          licenciaDiv.appendChild(marcaContainer);

          licenciasContainer.appendChild(licenciaDiv);

        } catch (error) {
          console.error("Error al procesar imagen:", error);
          alert(`No se pudo procesar la imagen ${archivo.name}.`);
        }
      }
    } finally {
      procesandoImagenes = false;
    }
  });
}

// Procesar y comprimir imagen.
function procesarImagen(archivo) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onerror = () => reject(new Error("No se pudo leer el archivo."));

    reader.onload = (event) => {
      const img = new Image();

      img.onerror = () => reject(new Error("La imagen no es válida."));

      img.onload = () => {
        let ancho = img.width;
        let alto = img.height;

        if (ancho > MAX_ANCHO) {
          alto = (alto * MAX_ANCHO) / ancho;
          ancho = MAX_ANCHO;
        }

        const canvas = document.createElement("canvas");
        canvas.width = Math.round(ancho);
        canvas.height = Math.round(alto);

        const ctx = canvas.getContext("2d");

        if (!ctx) {
          reject(new Error("No se pudo procesar la imagen."));
          return;
        }

        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        resolve(canvas.toDataURL("image/jpeg", CALIDAD));
      };

      img.src = event.target.result;
    };

    reader.readAsDataURL(archivo);
  });
}

// Validar antes de publicar.
if (formPublicacion) {
  formPublicacion.addEventListener("submit", (event) => {
    if (procesandoImagenes) {
      event.preventDefault();
      alert("Esperá a que terminen de procesarse las imágenes.");
      return;
    }

    const imagenesGuardadas = container.querySelectorAll(
      'input[name="imagenesBase64"]'
    );

    const licenciasSeleccionadas = licenciasContainer.querySelectorAll(
      'select[name="copyright"]'
    );

    const marcasAgua = licenciasContainer.querySelectorAll(
      'input[name="watermarkText"]'
    );

    if (imagenesGuardadas.length === 0) {
      event.preventDefault();
      alert("Debés seleccionar al menos una imagen.");
      return;
    }

    if (
      imagenesGuardadas.length !== licenciasSeleccionadas.length ||
      licenciasSeleccionadas.length !== marcasAgua.length
    ) {
      event.preventDefault();
      alert("Hay un problema con las imágenes seleccionadas.");
      return;
    }

    for (let i = 0; i < licenciasSeleccionadas.length; i++) {
      const licencia = licenciasSeleccionadas[i].value;
      const firma = marcasAgua[i].value.trim();

      if (!licencia) {
        event.preventDefault();
        alert(`Seleccioná la licencia de la fotografía ${i + 1}.`);
        licenciasSeleccionadas[i].focus();
        return;
      }

      if (licencia === "true" && !firma) {
        event.preventDefault();
        alert(`Escribí la firma de la fotografía ${i + 1}.`);
        marcasAgua[i].focus();
        return;
      }

      if (firma.length > MAX_MARCA_AGUA) {
        event.preventDefault();
        alert("La firma no puede superar los 200 caracteres.");
        marcasAgua[i].focus();
        return;
      }
    }
  });
}
