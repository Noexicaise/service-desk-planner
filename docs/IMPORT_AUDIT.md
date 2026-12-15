# Audit de l'import Excel — Calendar_2027.xlsm

Source : classeur `Calendar_2027.xlsm`, feuilles `General`, 19 feuilles techniciens, `Calculation` et `Summary`.

## Données extraites

- 19 fiches techniciens.
- 7 techniciens AMG.
- 11 techniciens HELPDESK.
- 1 technicien sans rôle renseigné.
- 522 affectations non vides datées en 2027.
- 12 dates provenant de la plage nommée `Holidays` de la feuille `Calculation`.

## Répartition des 522 choix importés

| Code | Nombre |
|---|---:|
| TW | 303 |
| AM | 100 |
| PT | 64 |
| PM | 23 |
| H | 16 |
| ALL | 15 |
| B | 1 |

## Règles observées dans les formules

- Les seules affectations comptabilisées comme permanences sont `AM`, `PM` et `ALL`.
- `ALL` compte à la fois dans la couverture AM et PM.
- Les minima affichés dans `General` sont 2 AM et 1 PM.
- Les formules de la feuille `Calculation` filtrent les techniciens sur `Role = HELPDESK` avant de compter AM/ALL et PM/ALL.
- Les jours fériés sont lus depuis la plage nommée `Holidays`.

## Précautions

- Le fichier ne fournit pas de minima distincts pour AMG : aucune valeur n'a été inventée.
- Le profil Nicaise Julien n'a pas de rôle renseigné dans la cellule D4 : il est importé avec `role = NULL`.
- Le classeur ne contient pas les identifiants de connexion ni les mots de passe. Les comptes Supabase devront être créés séparément et associés aux fiches techniciens.
- Les valeurs des affectations sont importées telles qu'elles sont présentes dans les cellules de choix. Les formules Excel ne sont pas exécutées par le script d'import.
