---
title: Inventaire — fonctionnement de STORE-ALL
tags:
  - store-all
  - architecture
  - inventaire
---

# Inventaire — fonctionnement de STORE-ALL

> [!info] Usage Obsidian
> Tout le contenu tabulaire est en **Mermaid** (comme les schemas) pour un rendu uniforme.
> Ouvre en **Reading view** (`Ctrl/Cmd + E`). Active le core plugin Mermaid si besoin.

Document de synthese : interactions utilisateurs / systeme, logique metier, integrations, schemas.

- **Projet :** `STORE-ALL`
- **Stack :** Spring Boot API `8085` · React/Vite `5176` · Postgres/Supabase `5634`
- **Package Java :** `com.storeall.api`

---

## 1. Vue d'ensemble

STORE-ALL est une plateforme e-commerce **multi-boutiques** (famille SPIRIT_S / STORE), isolee par ports et config.

```mermaid
flowchart TB
  subgraph vue [Zones techniques]
    direction TB
    B["Backend Spring Boot<br/>API REST · JWT · JPA · logique metier"]
    F["Frontend Vite + React<br/>Vitrine · admin · manager · PWA livreur"]
    P["Postgres Supabase<br/>Donnees metier · Auth admin livreurs"]
    M["Multi-tenant<br/>Table stores · entites avec store_id"]
  end
```

Boutiques bootstrap : `sucre` et `spirit` (defaut : `spirit`).

---

## 2. Acteurs et interactions

> [!note]
> Pas de compte client (commande invite).  
> Pas de role `SUPER_MANAGER` (nom de DTO seulement).

### Roles

```mermaid
flowchart TB
  subgraph roles [Acteur · Auth · Portee]
    direction TB
    R1["Client invite<br/>Auth: aucune · Portee: boutique courante"]
    R2["MANAGER<br/>Auth: JWT · Portee: une boutique"]
    R3["SUPER_ADMIN<br/>Auth: JWT · Portee: toutes boutiques"]
    R4["DELIVERY_AGENT<br/>Auth: JWT + Supabase mobile · Portee: pool global"]
  end
```

### Interactions principales

```mermaid
flowchart TB
  subgraph actions [Ce que chaque acteur fait]
    direction TB
    A1["Client<br/>Catalogue · panier · checkout · COD/YengaPay · WhatsApp · push"]
    A2["MANAGER<br/>Produits · commandes · sliders · reglages · dashboard"]
    A3["SUPER_ADMIN<br/>Tout manager + supervision · types · managers · boutiques · YengaPay · Sheets"]
    A4["DELIVERY_AGENT<br/>Claim CONFIRMED livraison · code · livre · FCM"]
  end
```

### Enum User.Role

Valeurs : `SUPER_ADMIN`, `MANAGER`, `DELIVERY_AGENT`  
Fichier : `entity/User.java`

### Session ClientSessionType

- Canaux : `web` ou `mobile` (alias `app`, `spirit`, `spirit-livraison`)
- Tokens separes : `tokenVersion` / `tokenVersionMobile` (1 session active par canal)

### Redirection apres login

```mermaid
flowchart LR
  SA[SUPER_ADMIN] --> SA1["/admin/super/orders"]
  MG[MANAGER] --> MG1["/manager/storeCode/dashboard"]
  DA[DELIVERY_AGENT] --> DA1["/delivery/dashboard"]
```

---

## 3. Architecture technique

```mermaid
flowchart TD
  A[Client / PWA livreur / App mobile] --> B[Frontend Vite]
  B --> C[Proxy /api vers 8085]
  C --> D[Filtres: ShopRewrite, RateLimit, JWT, StoreContext]
  D --> E[Controleurs et services]
  E --> F[(Postgres)]
  E --> G[Telegram]
  E --> H[YengaPay]
  E --> I[Google Sheets]
  E --> J[SSE / WebPush / FCM]
```

### Ports par defaut

```mermaid
flowchart LR
  subgraph ports [Service · Port]
    direction TB
    P1["API HTTP → 8085"]
    P2["Front Vite dev → 5176"]
    P3["Front preview → 4273"]
    P4["Postgres → 5634"]
    P5["Kong Supabase → 54521"]
  end
```

### Securite SecurityConfig

**Public (permitAll)**

- `/api/auth/**`, `/api/shop/**`, `/api/products/**`
- `/api/categories/**`, `/api/store/**`, `/api/sliders/**`, `/api/orders/**`
- `/api/public/**`, `/api/telegram/**`
- `/api/notifications/push/customer-subscribe`
- `/api/payments/yengapay/webhook`, `/uploads/**`

**Le reste :** JWT + `@PreAuthorize`  
Rate-limit : environ 10 commandes/min et 20 logins/min par IP.

---

## 4. Multi-boutique (tenant)

### Resolution StoreResolverService

1. Domaine `stores.domain` via Host / X-Forwarded-Host
2. Premier label du host = code boutique
3. Alias host (ex. sucrestore → sucre)
4. Header `X-Store-Code`
5. Defaut `spirit` (sauf `require-explicit-store=true`)

Boutique inactive → 403 `StoreInactiveException`.

### StoreContextFilter

```mermaid
flowchart TB
  subgraph tenant [Zone API · Comportement]
    direction TB
    T1["Routes publiques<br/>Tenant host / header"]
    T2["/api/manager/storeId<br/>Tenant = storeId du path"]
    T3["/api/super<br/>Contexte vide"]
    T4["/api/delivery<br/>Contexte vide · pool global"]
    T5["Webhooks Telegram<br/>Boutique via callback ou chat_id"]
  end
```

Front vitrine : `/api/shop/{code}/...` reecrit par `StorefrontShopPathRewriteFilter`.

---

## 5. Parcours client (vitrine)

### Routes front

```mermaid
flowchart TB
  subgraph routes [Route · Page]
    direction TB
    U1["/:storeCode → Vitrine"]
    U2["/:storeCode/cart → Panier"]
    U3["/:storeCode/commande → Livraison ou retrait"]
    U4["/:storeCode/checkout → Checkout livraison"]
    U5["/:storeCode/paiement/retour → Retour paiement"]
    U6["/:storeCode/paiement/whatsapp → Pont WhatsApp"]
  end
```

### Catalogue

- Endpoints : products, categories, sliders, store info, public settings
- Sync : `/api/public/catalog/sync`
- Templates : `default`, `alibaba`, `brandsama`
- PDF AcroForm : obligatoire avant ajout panier si template present

### Panier

- Zustand, cle `cart_{storeCode}`
- PDF remplis en memoire (`cartPdfBlobStore`)

### Checkout

```mermaid
flowchart LR
  subgraph delivery [DELIVERY]
    D1["Donnees: nom · tel · adresse · GPS/Maps"]
    D2["Total: sous-total + frais"]
  end
  subgraph pickup [PICKUP]
    P1["Donnees: nom · tel"]
    P2["Total: = sous-total"]
  end
```

Paiement : `COD` ou `YENGAPAY`.

### Creation commande OrderService.createOrder

1. Validation mode + config YengaPay si besoin
2. Numero `ORD-timestamp` + code 4 chiffres
3. Verrou produit, stock, prix **depuis la base**
4. PDF prive si template
5. Statut initial `PENDING`
6. COD → notifs immediates ; YengaPay → notifs apres `PAID`
7. Lien WhatsApp `wa.me`

> [!warning]
> En livraison, total et frais peuvent venir du client sans recalcul serveur strict.

---

## 6. Flux staff (MANAGER / SUPER_ADMIN)

### Front

```mermaid
flowchart TB
  subgraph staffFront [Zone · Garde · Contenu]
    direction TB
    F1["/manager/storeCode<br/>Garde: MANAGER<br/>dashboard · orders · products · slider · settings"]
    F2["/admin<br/>Garde: SUPER_ADMIN<br/>admin + super · orders · products · managers · types · stores · Sheets"]
  end
```

### Actions commandes

```mermaid
flowchart LR
  ACC[accept] --> ACC1["PENDING → CONFIRMED"]
  REJ[reject] --> REJ1["PENDING → REJECTED"]
  PUT[PUT status] --> PUT1["Force un statut"]
  PICK[complete-pickup] --> PICK1["CONFIRMED + code → DELIVERED"]
  DEL[Suppression] --> DEL1["SUPER_ADMIN seul"]
```

Telegram : boutons confirm / cancel sur nouvelle commande.

### Supervision SUPER_ADMIN

Boutiques CRUD, commandes globales, CSV produits, managers, types produit, Telegram plateforme, import Sheets, clear catalogue/commandes.

YengaPay settings : **SUPER_ADMIN seul**.

---

## 7. Flux livreur (DELIVERY_AGENT)

### Front `/delivery/dashboard`

Onglets : disponibles / mes commandes  
Polling ~5 s + SSE `new_delivery`

### API DeliveryController

```mermaid
flowchart TB
  subgraph deliveryApi [Endpoint · Logique]
    direction TB
    E1["GET /orders<br/>CONFIRMED · sans livreur · DELIVERY · toutes boutiques"]
    E2["PUT claim<br/>→ SHIPPED + CLAIMED"]
    E3["POST complete<br/>Code client → DELIVERED"]
    E4["PUT livraison<br/>Mobile: CLAIMED / DELIVERED / FAILED"]
    E5["devices<br/>register / unregister FCM"]
  end
```

Pre-assignation SUPER_ADMIN : `/api/delivery/global/assign`  
Les commandes **PICKUP** n'entrent pas dans le pool livreur.

---

## 8. Machines a etats

### Statuts commande

Valeurs : `PENDING`, `CONFIRMED`, `REJECTED`, `SHIPPED`, `DELIVERED`, `CANCELLED`

```mermaid
stateDiagram-v2
  [*] --> PENDING: createOrder
  PENDING --> CONFIRMED: accept ou Telegram
  PENDING --> REJECTED: reject ou Telegram
  PENDING --> CANCELLED: YengaPay fail
  CONFIRMED --> SHIPPED: claim livreur
  CONFIRMED --> DELIVERED: pickup plus code
  SHIPPED --> DELIVERED: complete plus code
  SHIPPED --> CANCELLED: failDelivery
```

### Paiement PaymentStatus

```mermaid
flowchart TB
  subgraph pay [Statut · Declencheur]
    direction TB
    S1["UNPAID — Commande COD"]
    S2["PENDING — Creation / webhook YengaPay pending"]
    S3["PAID — Webhook DONE ou retour succes"]
    S4["FAILED — Webhook failed / echec intent"]
    S5["CANCELLED — Webhook cancelled"]
  end
```

Methodes : `COD`, `YENGAPAY`  
Fulfillment : `DELIVERY`, `PICKUP`

### Assignation livraison

```mermaid
flowchart LR
  A[ASSIGNED] --> B[CLAIMED]
  B --> C[DELIVERED]
  B --> D[FAILED]
```

---

## 9. Integrations externes

```mermaid
flowchart TB
  subgraph integ [Integration · Usage]
    direction TB
    I1["Telegram — Notif commande + callbacks confirm/cancel"]
    I2["YengaPay — Intent paiement + webhook HMAC"]
    I3["Google Sheets — Import produits · export commandes · miroir"]
    I4["Web Push VAPID — Staff + client lie a orderNumber"]
    I5["SSE — new_order · order_status · new_delivery"]
    I6["FCM — App mobile livreur / staff"]
    I7["Supabase Auth Admin — Creation comptes livreurs"]
    I8["WhatsApp — Liens wa.me uniquement"]
    I9["PDF — Formulaires produit + stockage prive"]
  end
```

### Outbox notifications

Canaux : TELEGRAM, FCM, WEBPUSH  
Evenements : NEW_ORDER_ADMIN, ORDER_STATUS_ADMIN, NEW_DELIVERY, CUSTOMER_STATUS  
Statuts : PENDING, IN_PROGRESS, SENT, RETRY, DEAD

---

## 10. Entites principales

```mermaid
flowchart TB
  subgraph entities [Entites]
    direction TB
    E1["Store · User · Category · Product"]
    E2["ProductType · StoreProductType"]
    E3["Order · OrderItem · OrderStatusHistory"]
    E4["DeliveryAssignment · DeliveryDeviceToken"]
    E5["PushSubscription · CustomerPushSubscription"]
    E6["NotificationOutbox · AppSetting · Slider · SliderImage"]
  end
```

Champs produit notables : `purchaseAllowed`, `active`, `externalId`, `volumeWeight`, `templatePdfUrl`, `pdfDropdownAllowedOptionsJson`

---

## 11. Endpoints cles

```mermaid
flowchart TB
  subgraph ep [Endpoints par zone]
    direction TB
    P["Public / client<br/>shop · products · POST /orders · YengaPay · push"]
    M["Manager / Admin<br/>/api/manager/storeId · /api/super · SSE admin"]
    L["Livreur<br/>/api/delivery/orders · claim · complete · devices · SSE"]
    A["Auth<br/>POST /api/auth/login → JWT + roles + boutique"]
  end
```

---

## 12. Correctifs appliques (securite / metier / UX)

Les points critiques suivants ont ete corriges dans le code :

1. Total et frais de livraison recalcules serveur (`DeliveryPricingService`)
2. Confirmation YengaPay uniquement via webhook HMAC (retour URL lecture seule)
3. Secret Telegram obligatoire sur les webhooks (401 sinon)
4. `confirmationCode` masque dans l'API livreur (`DeliveryOrderResponse`)
5. Prod : reset admin interdit + secret Telegram requis si webhook URL
6. Machine a etats stricte sur `updateOrderStatus`
7. Restauration stock sur reject / cancel / failDelivery
8. Front admin : `accept` / `reject` pour les commandes PENDING
9. SSE / WebPush / FCM admin filtres par boutique
10. Export Sheets planifie par boutique avec `StoreContext`
11. Job outbox `NotificationOutboxProcessor` (retry PENDING/RETRY)
12. UX : echec livraison PWA + suivi public `/{storeCode}/suivi`

---

## 13. Schemas recapitulatifs

### 13.1 Architecture acteurs et systeme

```mermaid
flowchart TB
  subgraph acteurs [Acteurs]
    C[Client invite]
    M[MANAGER]
    SA[SUPER_ADMIN]
    L[DELIVERY_AGENT]
  end

  subgraph front [Frontend Vite]
    V[Vitrine storeCode]
    AM[manager storeCode]
    AA[admin et super]
    AD[delivery dashboard]
  end

  subgraph api [API Spring 8085]
    SC[StoreContext]
    OS[OrderService]
    PS[ProductService]
    DS[Delivery claim complete]
    INT[YengaPay Telegram SSE]
  end

  subgraph data [Postgres multi-tenant]
    ST[(stores)]
    PR[(products)]
    OR[(orders)]
    US[(users)]
  end

  C --> V --> SC
  M --> AM --> SC
  SA --> AA --> SC
  L --> AD --> DS

  SC --> OS
  SC --> PS
  OS --> OR
  OS --> PR
  PS --> PR
  OS --> INT
  DS --> OR
  ST --- PR
  ST --- OR
  ST --- US
```

### 13.2 Cycle de vie commande

```mermaid
flowchart TD
  CREATE[createOrder] --> PENDING
  PENDING -->|accept / Telegram| CONFIRMED
  PENDING -->|reject / Telegram| REJECTED
  PENDING -->|YengaPay fail| CANCELLED1[CANCELLED]
  CONFIRMED -->|claim livraison| SHIPPED
  CONFIRMED -->|pickup + code| DELIVERED1[DELIVERED]
  SHIPPED -->|complete + code| DELIVERED2[DELIVERED]
  SHIPPED -->|failDelivery| CANCELLED2[CANCELLED]
```

### 13.3 Parcours bout-en-bout

```mermaid
flowchart TD
  A[Catalogue] --> B[Panier et PDF optionnel]
  B --> C{Mode}
  C -->|DELIVERY| D[Checkout + frais]
  C -->|PICKUP| E[Nom + telephone]
  D --> F{Paiement}
  E --> F
  F -->|COD| G[Order PENDING]
  F -->|YengaPay| H[Intent puis PAID]
  H --> G
  G --> I[WhatsApp + code]
  I --> J[Manager ou Telegram]
  J -->|CONFIRMED livraison| K[Pool livreurs]
  J -->|CONFIRMED retrait| L[Retrait boutique]
  K --> M[Claim puis SHIPPED puis code puis DELIVERED]
  L --> N[complete-pickup puis DELIVERED]
```

### 13.4 Matrice roles et capacites

```mermaid
flowchart LR
  subgraph publicZone [Public]
    P1[Catalogue panier commande]
    P2[YengaPay webhook]
    P3[Push client]
  end

  subgraph managerZone [MANAGER une boutique]
    M1[Produits commandes sliders]
    M2[Reglages hors YengaPay]
    M3[Dashboard]
  end

  subgraph superZone [SUPER_ADMIN global]
    S1[Tout manager toute boutique]
    S2[Boutiques managers types]
    S3[YengaPay Sheets supervision]
  end

  subgraph deliveryZone [DELIVERY_AGENT global]
    D1[Commandes CONFIRMED livraison]
    D2[Claim complete FCM]
  end
```

---

## 14. Synthese

STORE-ALL isole chaque boutique, laisse le client commander sans compte, fait valider au manager ou via Telegram, puis livre via un pool d'agents ou un retrait magasin, avec paiement COD ou YengaPay et sync Sheets / Telegram autour du cycle :

`PENDING → CONFIRMED → SHIPPED ou PICKUP → DELIVERED`

---

*Genere a partir du code source STORE-ALL (controleurs, services, securite, front App.jsx, entites).*
