# Política de Privacidad y Protección de Datos Personales (LOPDP Ecuador)

**Última actualización:** 26 de diciembre de 2026  
**Responsable del tratamiento:** Comité de Padres de Familia — Unidad Educativa Particular Hermano Miguel "La Salle", Tulcán, Ecuador  
**Finalidad:** Gestión voluntaria del Gran Bingo Virtual Solidario (período lectivo **2026–2027**).

## 1. Datos que recopilamos (principio de minimización)
Únicamente se recopilan los datos estrictamente necesarios para emitir y entregar cartones, notificar resultados y transparentar la rendición de cuentas:
- **Nombre del participante** (en vistas públicas como Pantalla TV y avisos grupales de WhatsApp se muestra solo primer nombre e inicial, p. ej. `María P.`).
- **Número de WhatsApp / teléfono** (enmascarado como `******4567` en tablas operativas y exportaciones CSV).
- **Curso o paralelo** (opcional, para seguimiento voluntario).
- **Cédula ecuatoriana (opcional):** validada mediante dígito verificador módulo 10 y **nunca almacenada en texto plano**. Se guarda únicamente su huella criptográfica `SHA-256` con sal por sala y los últimos 4 dígitos enmascarados (`******0014`).
- **Referencias de pago / comprobante bancario** (sin almacenar números de tarjeta ni claves bancarias).

## 2. Base legal y consentimiento
El tratamiento se fundamenta en el **consentimiento libre, específico, informado e inequívoco** otorgado por el participante o comprador al momento de adquirir una tabla voluntaria, conforme a la **Ley Orgánica de Protección de Datos Personales (LOPDP) de Ecuador**.

## 3. Medidas técnicas de seguridad (ISO/IEC 27001)
- Contraseñas de operadores protegidas con **`PBKDF2-SHA256` (100 000 iteraciones + salt aleatorio único)** y bloqueo automático tras 5 intentos fallidos.
- Sesiones efímeras revocables (`sessionStorage` en navegador; hash `SHA-256` en D1 en la nube).
- Auditoría forense inmutable de accesos, ediciones y anulaciones (cero borrado físico de registros financieros).
- Informes oficiales sellados con huella criptográfica **`SHA-256`** verificable.
- Sorteo con generador criptográfico **`crypto.getRandomValues`**.
- Cero venta, cesión o uso comercial de datos con terceros.

## 4. Plazo de conservación
Los datos personales de los participantes se conservan exclusivamente durante el **período lectivo 2026–2027** y el plazo legal requerido para respaldo contable y rendición de cuentas del Comité. Posteriormente se eliminarán o anonimizarán de forma segura.

## 5. Derechos del titular (ARCO)
Todo titular puede ejercer sus derechos de **acceso, rectificación, actualización, eliminación, oposición y portabilidad** escribiendo al canal oficial del Comité de Padres de Familia (configurable en la plataforma). Las solicitudes se atienden dejando trazabilidad sin afectar la integridad contable de actas cerradas.
