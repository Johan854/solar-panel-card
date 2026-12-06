# Solar Panel Card

Carte Home Assistant de suivi de la **production** et du **rendement** de panneaux solaires.
Style verre, thème clair/sombre automatique, éditeur visuel, en français.

- Photo de tes panneaux en tête de carte, avec la puissance en direct et le % de la puissance crête
- Irradiance, énergie du jour, rendement instantané et du jour (taux de performance)
- Deux façons de juger le rendement, affichables ensemble :
  - **selon la prévision** : production réelle comparée à Forecast.Solar ;
  - **selon la sonde** : production comparée à l'irradiance mesurée (taux de performance).
- Jauges « santé de l'installation » : Anormal / À surveiller / Bon (seuils réglables)
- Graphique sur 6 à 72 h : production réelle, prévue et attendue sur le même axe (ou irradiance)
- **Îlots** : un bloc par groupe de panneaux, avec sa photo, sa puissance, son pyranomètre et sa température
- Nuance de couleur commune à mes cartes (Braise, Océan, Lagon, Forêt, Lavande, Framboise, Ambre, Ardoise ou personnalisée) ; un clic sur une valeur ouvre l'entité

## Installation (HACS)

1. HACS → menu ⋮ → **Dépôts personnalisés** → `https://github.com/Johan854/solar-panel-card`, type **Tableau de bord**
2. Installe **Solar Panel Card**, puis recharge le navigateur
3. Mets ta photo dans `/config/www/image/` (par exemple `panneaux.png`)

## Configuration

```yaml
type: custom:solar-panel-card
title: Production solaire
image: /local/image/panneaux.png
theme: auto
nuance: ambre
power: sensor.esp_tableau_production_solaire_puissance
peak_power: 1440
irradiance: sensor.irradiance_estimee
energy_today: sensor.solaire_energie_jour
pr_now: sensor.taux_de_performance_solaire_instantane
pr_today: sensor.taux_de_performance_solaire_du_jour
forecast_power: sensor.power_production_now_3
realisation_now: sensor.realisation_solaire_instantanee
realisation_today: sensor.realisation_solaire_du_jour
expected_power: sensor.production_attendue_sonde
show_chart: true
chart_hours: 24
```

### Avec plusieurs îlots

Si `power` est vide, la carte additionne la puissance des îlots. Même chose pour `peak_power`.

```yaml
type: custom:solar-panel-card
title: Production solaire
image: /local/image/panneaux.png
irradiance: sensor.pyranometre_garage
ilots:
  - name: Toit du garage
    image: /local/image/panneaux_garage.png
    power: sensor.ilot_garage_puissance
    peak_power: 1440
    irradiance: sensor.pyranometre_garage
    temperature: sensor.temp_panneau_garage
  - name: Abri de jardin
    image: /local/image/panneaux_abri.png
    power: sensor.ilot_abri_puissance
    peak_power: 1440
    irradiance: sensor.pyranometre_abri
```

### Options

| Option | Description | Défaut |
|---|---|---|
| `title` | Titre | Production solaire |
| `icon` | Icône du titre | mdi:solar-panel-large |
| `image` | Photo des panneaux | dessin intégré |
| `image_height` | Hauteur de la photo (px) | 170 |
| `image_fit` | `cover` ou `contain` | cover |
| `theme` | `auto`, `light` ou `dark` | auto |
| `nuance` | `theme`, `braise`, `ocean`, `lagon`, `foret`, `lavande`, `framboise`, `ambre`, `ardoise` ou `perso` | theme |
| `nuance_perso` | Couleur personnalisée `[r, g, b]` (avec `nuance: perso`) | — |
| `intensite` | Intensité de la nuance sur le fond (0 à 2) | 1 |
| `power` | Puissance produite (W) | — |
| `peak_power` | Puissance crête (Wc), un nombre ou une entité | — |
| `irradiance` | Irradiance (W/m²) | — |
| `temperature` | Température des panneaux | — |
| `energy_today` | Énergie du jour (kWh) | — |
| `pr_now` | Rendement instantané (%). Si absent, il est calculé avec `peak_power` et `irradiance` | calculé |
| `pr_today` | Rendement du jour (%) | — |
| `forecast_power` | Production prévue maintenant (W), par ex. Forecast.Solar | — |
| `realisation_now` | Production vs prévision instantanée (%). Si absent, calculée avec `forecast_power` | calculé |
| `realisation_today` | Production vs prévision du jour (%) | — |
| `fc_good` / `fc_warn` | Seuils de la jauge « selon la prévision » (%) | 90 / 70 |
| `expected_power` | Production attendue en W (par ex. d'après la sonde), tracée sur le même axe que la production | — |
| `chart_irradiance` | Garder aussi la courbe d'irradiance quand `expected_power` est renseigné | false |
| `show_chart` | Graphique | true |
| `chart_hours` | Durée du graphique (h) | 24 |
| `pr_good` / `pr_warn` | Seuils de la jauge « selon la sonde » (%) | 75 / 60 |
| `ilots` | Liste des îlots (`name`, `image`, `power`, `peak_power`, `irradiance`, `temperature`) | — |

Les capteurs `irradiance_estimee`, `solaire_energie_jour`, `taux_de_performance_*` et `realisation_solaire_*` viennent du package [`examples/solaire_rendement.yaml`](examples/solaire_rendement.yaml).

## Licence

MIT
