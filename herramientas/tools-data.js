"use strict";

/* Catálogo único. Cada herramienta tiene el mismo formato visual.
   Para incorporar una nueva, basta añadirla a su categoría. */
const SITE_TOOLS = [
  {
    categoryKey: "cat_radio",
    categoryEs: "Comunicaciones",
    categoryEn: "Communications",
    iconClass: "radio",
    tools: [
      {
        key: "tool_antennas",
        titleEs: "Calculadora de Antenas",
        titleEn: "Antenna Calculator",
        descriptionEs: "Calcula las dimensiones de una antena.",
        descriptionEn: "Calculate antenna dimensions.",
        icon: "antenna",
        url: "herramientas/radioaficion/antenas/"
      },
      {
        key: "tool_earthquakes",
        titleEs: "Monitor de Sismos",
        titleEn: "Earthquake Monitor",
        descriptionEs: "Consulta la actividad sísmica en el mapa.",
        descriptionEn: "View seismic activity on a map.",
        icon: "activity",
        url: "herramientas/sismos/",
        analyticsTool: "Monitor de Sismos",
        analyticsEvent: "acceso_herramienta"
      },
      {
        key: "tool_radio_global",
        titleEs: "Radio Global",
        titleEn: "Global Radio",
        descriptionEs: "Escucha emisoras de distintos países.",
        descriptionEn: "Listen to radio stations around the world.",
        icon: "radio",
        url: "herramientas/radio-global/",
        analyticsTool: "Radio Global",
        analyticsEvent: "acceso_herramienta"
      }
    ]
  },
  {
    categoryKey: "cat_supplychain",
    categoryEs: "Inventarios",
    categoryEn: "Inventory",
    iconClass: "sc",
    tools: [
      {
        key: "tool_rop",
        titleEs: "Punto de Reorden (ROP)",
        titleEn: "Reorder Point (ROP)",
        descriptionEs: "Determina cuándo reponer un inventario.",
        descriptionEn: "Determine when to replenish inventory.",
        icon: "package",
        url: "herramientas/supplychain/rop/"
      }
    ]
  },
  {
    categoryKey: "cat_comex",
    categoryEs: "Comercio exterior",
    categoryEn: "International trade",
    iconClass: "sc",
    tools: [
      {
        key: "tool_import_cost",
        titleEs: "Costeo Importación",
        titleEn: "Import Cost Calculator",
        descriptionEs: "Estima fletes, seguros, costos logísticos e impuestos de una importación.",
        descriptionEn: "Estimate import freight, insurance, logistics costs and taxes.",
        statusEs: "Versión beta",
        statusEn: "Beta version",
        icon: "package",
        url: "herramientas/costeo-importacion/",
        analyticsTool: "Costeo Importación",
        analyticsEvent: "acceso_herramienta"
      }
    ]
  },
  {
    categoryKey: "cat_finance",
    categoryEs: "Finanzas",
    categoryEn: "Finance",
    iconClass: "fin",
    tools: [
      {
        key: "tool_cashflow",
        titleEs: "Flujo Caja PYME",
        titleEn: "SME Cash Flow",
        descriptionEs: "Proyecta ingresos, egresos y liquidez.",
        descriptionEn: "Project income, expenses and liquidity.",
        icon: "chart",
        url: "herramientas/flujo-caja-pyme/"
      },
      {
        key: "tool_installments",
        titleEs: "Simulador de Cuotas",
        titleEn: "Installment Simulator",
        descriptionEs: "Simula cuotas y costos de financiamiento.",
        descriptionEn: "Simulate instalments and financing costs.",
        icon: "calculator",
        url: "herramientas/simulador-cuotas/"
      },
      {
        key: "tool_sale_price",
        titleEs: "Cálculo Precio Venta",
        titleEn: "Sale Price Calculator",
        descriptionEs: "Estima precios de venta y márgenes.",
        descriptionEn: "Estimate sale prices and profit margins.",
        icon: "tag",
        url: "herramientas/calculo-precio-venta/"
      }
    ]
  },
  {
    categoryKey: "cat_mobility",
    categoryEs: "Movilidad",
    categoryEn: "Mobility",
    iconClass: "mobility",
    tools: [
      {
        key: "tool_tag",
        titleEs: "Calculadora de TAG y peajes",
        titleEn: "TAG and Toll Calculator",
        descriptionEs: "Explora pórticos y prepara tu recorrido.",
        descriptionEn: "Explore toll points and plan your trip.",
        statusEs: "Versión beta",
        statusEn: "Beta version",
        icon: "car",
        url: "herramientas/calculadora-tag/",
        analyticsTool: "Calculadora de TAG y peajes",
        analyticsEvent: "acceso_herramienta"
      }
    ]
  },
  {
    categoryKey: "cat_games",
    categoryEs: "Videojuegos",
    categoryEn: "Games",
    iconClass: "games",
    tools: [
      {
        key: "tool_games",
        titleEs: "Zona de juegos",
        titleEn: "Gaming Zone",
        descriptionEs: "Juegos de código abierto en tu navegador. Comienza con Freedoom.",
        descriptionEn: "Open-source games in your browser. Start with Freedoom.",
        icon: "gamepad",
        url: "herramientas/videojuegos/",
        analyticsTool: "Zona de juegos",
        analyticsEvent: "acceso_herramienta"
      }
    ]
  },
  {
    categoryKey: "cat_other",
    categoryEs: "Otros",
    categoryEn: "Other",
    iconClass: "other",
    tools: [
      {
        key: "tool_codes",
        titleEs: "Generador de Códigos",
        titleEn: "Code Generator",
        descriptionEs: "Crea códigos para distintas aplicaciones.",
        descriptionEn: "Create codes for different applications.",
        icon: "qr",
        url: "herramientas/generador-codigos/"
      },
      {
        key: "tool_steganography",
        titleEs: "Esteganografía",
        titleEn: "Steganography",
        descriptionEs: "Explora cómo ocultar información.",
        descriptionEn: "Explore how information can be hidden.",
        icon: "lock",
        url: "herramientas/esteganografia/"
      },
      {
        key: "tool_random",
        titleEs: "Azar",
        titleEn: "Random",
        descriptionEs: "Genera resultados aleatorios y juega.",
        descriptionEn: "Generate random results and play.",
        icon: "dice",
        url: "herramientas/azar/"
      }
    ]
  }
];
