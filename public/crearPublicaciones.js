
const inputImagenes = document.getElementById("imagenes");
const preview = document.getElementById("preview");
const container = document.getElementById("imagenesContainer");
const formPublicacion = document.getElementById("formPublicacion");

const MAX_ANCHO = 700;
const CALIDAD = 0.5;

if (inputImagenes && preview && container) {
  inputImagenes.addEventListener("change", async (e) => {
    const archivos = Array.from(e.target.files || []);

    preview.innerHTML = "";
    container.innerHTML = "";

    for (const archivo of archivos) {
      if (!archivo.type.startsWith("image/")) {
        alert("Solo se permiten imágenes.");
        continue;
      }

      try {
        const base64 = await procesarImagen(archivo);

        const input = document.createElement("input");
        input.type = "hidden";
        input.name = "imagenesBase64";
        input.value = base64;
        container.appendChild(input);

        const imgPreview = document.createElement("img");
        imgPreview.src = base64;
        imgPreview.style.cssText =
          "width:80px;height:80px;object-fit:cover;border-radius:8px;";
        preview.appendChild(imgPreview);
      } catch (error) {
        console.error("Error al procesar imagen:", error);
        alert(`No se pudo procesar la imagen ${archivo.name}.`);
      }
    }
  });
}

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

if (formPublicacion) {
  formPublicacion.addEventListener("submit", (event) => {
    const imagenesGuardadas = container
      ? container.querySelectorAll('input[name="imagenesBase64"]')
      : [];

    if (imagenesGuardadas.length === 0) {
      event.preventDefault();
      alert("Debés seleccionar al menos una imagen y esperar a que se procese.");
    }
  });
}
