# Jeu de test OCR

Chaque page se compose de deux fichiers de même nom :

- `nom.png` : l'image de la page (rendue à l'échelle 1,5, comme en production) ;
- `nom.mots.txt` : un mot ou groupe de mots par ligne, **visibles sur la page**
  (noms propres, termes rares, nombres : ce que l'OCR rate le plus souvent).

Le score d'une configuration est le **rappel** : la part de ces mots retrouvés
dans le texte lu (sans tenir compte des accents ni de la casse).

Les fichiers de départ (`cours-p005`, `cours-p006`) ont été écrits en lisant
l'image : relisez-les. Ajoutez 20 à 30 pages variées (scan courbé, tableau,
QCM, annales) pour que le score devienne significatif, puis lancez :

    npm run evaluer:ocr
