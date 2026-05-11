# Mahal Moulaye

Application web complete pour une boutique d'habits, avec backend, catalogue client,
commandes et espace admin protege.

## Lancer l'application

Dans ce dossier :

```powershell
npm start
```

Puis ouvre :

```text
http://127.0.0.1:3000
```

## Espace admin

Mot de passe de demonstration :

```text
moulaye123
```

Pour changer le mot de passe sans modifier le code :

```powershell
$env:ADMIN_PASSWORD="nouveau-mot-de-passe"; npm start
```

Seul l'admin connecte peut :

- ajouter un article ;
- modifier un article ;
- mettre ou enlever une promotion ;
- marquer un article comme vendu pour le cacher aux clients ;
- supprimer un article ;
- voir les commandes recues.

Les routes admin du backend refusent les modifications sans jeton de connexion.

## Donnees

Les articles sont gardes dans :

```text
data/products.json
```

Les commandes sont gardees dans :

```text
data/orders.json
```

## Contact

Le numero WhatsApp peut etre change au lancement :

```powershell
$env:CONTACT_PHONE="22200000"; npm start
```

Utilise le format international sans `+`.
