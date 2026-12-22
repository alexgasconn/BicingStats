# Bicing Wrapped (No Oficial) 🚲🎁

Visualitza les teves estadístiques del Bicing de Barcelona de forma privada, detallada i interactiva.

![React](https://img.shields.io/badge/React-18-blue)
![TypeScript](https://img.shields.io/badge/TypeScript-5-blue)
![Tailwind](https://img.shields.io/badge/Tailwind-3-38bdf8)
![Privadesa](https://img.shields.io/badge/Privadesa-Local%20Only-green)

## 📌 Què és això?

**Bicing Wrapped** és una aplicació web que agafa els fitxers d'exportació de **Smou** (l'app oficial) i genera un informe anual (o històric) del teu ús de la bicicleta compartida. Com que Bicing no ofereix un resum anual oficial com fa Spotify, aquesta eina omple aquest buit.

Inclou:
*   📊 **KPIs:** Total de Km, Temps, Racha màxima i Estalvi de CO2.
*   📅 **Mapa de calor anual** (estil GitHub) per veure la teva constància diària.
*   ⚡ **Mecànica vs Elèctrica:** Analitza quin tipus de bici fas servir més.
*   🕒 **Anàlisi d'hàbits:** Hores punta, dies preferits i estacionalitat mensual, amb barres apilades i filtres per tipus de bici.
*   🚲 **Flota:** Descobreix quines bicis has repetit més, cerca per ID i veu el teu "àlbum de cromos" de bicicletes.
    El mapa de cobertura mostra el percentatge de números utilitzats per sèrie i una quadrícula de números possibles, acolorida segons el tipus de bici utilitzada. No és un cens de bicicletes existents o actives.
    El gràfic d'evolució mostra per any o mes les bicis diferents acumulades des del principi de l'historial fins a cada període, dividides per l'ID més alt de tot l'historial carregat. El filtre limita els períodes visibles, però inclou les bicis anteriors en el càlcul acumulat. Aquest denominador és una aproximació fixa, no el nombre real de bicicletes de la flota.
*   🗺️ **Mapa:** Estacions d'origen i destinació sobre un mapa clar, mapa de calor, rutes i barris més utilitzats, distància en línia recta i desnivell net entre estacions. Cada estació i ruta permet consultar hores, bicicletes, tipus, costos originals i trajectes.
    El mode «Rutes» dibuixa línies rectes entre estacions: les més freqüents són més gruixudes i d'un vermell més intens. Un lliscador permet mostrar només les rutes amb un mínim de viatges al període seleccionat; clicar una línia n'obre el detall. Cada sentit es compta per separat i les línies dels dos sentits se superposen. Les rutes sense dues ubicacions conegudes i diferents no es dibuixen.
*   📍 **Estacions:** Àlbum cercable per número, nom, barri o districte, amb estacions utilitzades i pendents, rànquing de sortides i arribades, descobertes mensuals acumulades dins del filtre, hores d'ús i barris. La cobertura compara només les estacions presents al catàleg disponible, no la xarxa històrica. Cada sortida i arribada és un moviment; un trajecte circular compta dos moviments però un sol trajecte a l'estació. Les estacions repetides són les utilitzades en dos o més trajectes del període. Les descobertes, dies i primer/darrer ús s'assignen a la data d'inici del trajecte; les hores d'arribada utilitzen l'hora real de finalització.
    Per barri es mostra el percentatge d'estacions del catàleg utilitzades i el pes dels seus moviments sobre tots els moviments identificats, inclosos els de barri desconegut. Aquests darrers s'indiquen a part i no s'assignen a cap barri.
*   🔎 **Detall:** Des de la flota i el calendari anual es pot obrir l'anàlisi de cada bicicleta i de cada dia amb trajectes. Les estadístiques respecten el filtre de dates i els tipus de bicicleta són estimats.
*   📋 **Llistat i Exportació:** Taula detallada amb tots els viatges, alertes per excessos de temps (>30min) i exportació a Excel net.
*   💰 **Calculadora de costos:** Quant et costa realment cada viatge (incloent la quota anual i extres).

## 🔒 Privadesa

**Tota la màgia passa al teu navegador.**
Els fitxers Excel/CSV que puges **NO** s'envien a cap servidor. El processament és 100% *Client-Side*. Pots desconnectar internet abans de pujar el fitxer i l'aplicació seguirà funcionant perfectament. Les teves dades no surten mai del teu dispositiu.

També pots importar tot l'historial disponible des de l'inici de Bicing (2007) directament des de Smou. El navegador envia el correu i la contrasenya directament a Smou per iniciar sessió; l'aplicació no els desa ni els envia a cap servidor propi. La sessió només es manté en memòria durant la importació. Aquesta opció necessita internet i utilitza una API interna de Smou, que pot canviar sense avís. Es comparen intervals i se subdivideixen si els resultats no coincideixen, però això no garanteix detectar tots els possibles truncaments de Smou. L'opció de pujar fitxers continua disponible.

La importació comprova primer els anys sense trajectes i consulta els altres en intervals de dos mesos, amb un màxim de sis peticions simultànies. Si Smou no pot generar l'Excel d'algun interval curt, es recuperen els trajectes de la llista de Smou amb el cost original desconegut. Això pot afectar la detecció del tipus de bicicleta. El percentatge d'importació indica la proporció del període històric comprovat, no la proporció de trajectes descarregats.

Els trajectes importats, incloent-hi les estacions i hores, es desen a IndexedDB al navegador i es poden recuperar o esborrar des de la pantalla inicial. L'última importació substitueix l'historial desat. Qualsevol persona amb accés a aquest perfil del navegador podria consultar-los. Els tipus de bicicleta estimats es desen a l'emmagatzematge local del navegador; per eliminar-los també, esborra les dades del lloc al navegador.

A la pantalla inicial, «Utilitzar les dades desades» permet obrir l'historial sense repetir la importació de Smou. Aquest accés apareix destacat damunt de les dues opcions d'importació: automàtica amb Smou i manual amb fitxers, en paral·lel a l'escriptori i apilades al mòbil.

La importació de Smou consulta el detall de cada trajecte per obtenir les estacions; si falta algun detall, conserva la resta de dades. Els fitxers originals de Smou no solen contenir les estacions; les exportacions noves de l'aplicació sí que les conserven. El mapa descarrega el catàleg públic GBFS de Bicing sense incloure-hi els teus trajectes (el servidor veu la teva adreça IP) i el desa al navegador. Si una estació ja no és al catàleg i no s'ha desat abans, pot faltar-ne la ubicació. El mapa de carrers es descarrega de CARTO/OpenStreetMap: el proveïdor veu la teva adreça IP i les zones consultades, però no els teus trajectes. La clau de CARTO es configura amb `VITE_CARTO_API_KEY` a l'entorn de compilació o al fitxer local `.env.local`, que no es versiona. Com que el mapa es carrega al navegador, la clau compilada és visible per a qui pugui accedir a l'aplicació i s'envia a CARTO amb les imatges. La distància és en línia recta i el desnivell és la diferència neta entre altituds, no la ruta ni la pujada real acumulada. Els detalls mostren únicament els costos originals disponibles i indiquen quants són desconeguts.

## 🚀 Com col·laborar

El projecte està organitzat per ser fàcil d'entendre i estendre.

### Estructura de Carpetes

*   `components/`: Elements de la UI (Gràfics, Targetes, Vistes).
    *   `views/`: Les 3 pestanyes principals (`Wrapped`, `Evolució`, `Flota`).
*   `hooks/`: Lògica de negoci.
    *   `useBicingStats.ts`: Aquí és on passa tota la matemàtica. Transforma la llista de viatges en estadístiques.
*   `utils/`: Parsers per llegir els fitxers XLS/CSV bruts de Smou.
*   `data/`: Dades estàtiques (IDs de bicis elèctriques/mecàniques).
*   `types.ts`: Definicions de TypeScript.

El mode de mostra incorpora tots els fitxers `.xlsx` de `data/` presents en iniciar Vite o compilar l'aplicació. Cal tornar a compilar i desplegar per actualitzar-los en producció. Aquests fitxers es distribueixen amb l'aplicació: no hi incloguis dades privades si el desplegament és públic. També es poden carregar manualment les exportacions Excel generades per l'aplicació.

En carregar dades, els registres amb la mateixa bicicleta i hora exacta d'inici es consideren duplicats i es conserva el de pagament, si n'hi ha. El tipus és únic per número. El model i la propulsió del detall de Smou tenen prioritat: `BOOST` o una propulsió que contingui `ELECTRIC` indiquen elèctrica; `ICONIC`, `FIT`, `HUMAN` o `MECHANICAL` indiquen mecànica. Si hi ha dades contradictòries, preval la indicació elèctrica. Les exportacions originals de Smou poden no incloure aquests camps; importa l'historial des de Smou per obtenir-los quan estiguin disponibles.

Sense aquesta informació s'utilitzen les llistes d'IDs coneguts i després els imports originals de la tarifa plana. Un import positiu en un trajecte de fins a 30 minuts es considera elèctric, inclosos imports històrics diferents de 0,35 €; per als trajectes més llargs es comparen els imports amb els suplements de la tarifa. El cost pot ser enganyós: un trajecte gratuït no garanteix que la bici sigui mecànica. Un import elèctric té prioritat sobre un de mecànic; si no hi ha evidència reconeguda, s'assumeix elèctrica. La classificació utilitza tot l'historial carregat i l'evidència desada, independentment del filtre de dates o de la tarifa escollida per calcular costos. Sense dades de model o propulsió és una estimació, no una identificació oficial.

### Instal·lació

Aquest projecte utilitza React + Vite.

1.  Clonar el repositori.
2.  `npm install`
3.  `npm run dev`

### Idees per millorar

*   Afegir suport per a mapes (si Smou exportés coordenades en el futur).
*   Millorar l'estimació de distància basada en rutes reals (més complex).
*   Afegir mode fosc.

## 📄 Llicència

Projecte Open Source no oficial. No afiliat a Bicing, Ajuntament de Barcelona o Smou.