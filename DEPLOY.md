# Deployment Guide — MAA CT Scan Diagnostic Center on AWS EC2 (Docker + Nginx + SSL)

Yeh guide step-by-step batati hai ki MAA CT Scan Diagnostic Center ko ek **AWS EC2 (Ubuntu)** server par
Docker ke saath kaise deploy karein, Nginx reverse proxy lagayein, aur
**Let's Encrypt (Certbot)** se free HTTPS enable karein.

Domain used: `software.maactscandiagnosticcentre.in`

Stack jo deploy hoga:

| Service  | Kaam |
| -------- | ---- |
| `app`    | Node/Express server jo built React frontend bhi serve karta hai (port 5000) |
| `nginx`  | Port 80/443 par reverse proxy |
| `certbot`| SSL certificate issue + auto-renew (har 12 ghante) |

Database SQLite `data.db` ek Docker volume (`maactscan_data`) mein persist hota hai,
isliye container restart/redeploy par data safe rehta hai.

---

## Step 1 — AWS EC2 instance & Security Group

1. AWS Console → **EC2 → Launch Instance**.
2. AMI: **Ubuntu Server 22.04 LTS** (ya 24.04).
3. Instance type: `t2.micro` / `t3.micro` (chhote centre ke liye kaafi hai).
4. Key pair banao aur `.pem` file safe rakho.
5. **Security Group** mein ye inbound rules add karo:

   | Type  | Port | Source    |
   | ----- | ---- | --------- |
   | SSH   | 22   | My IP     |
   | HTTP  | 80   | 0.0.0.0/0 |
   | HTTPS | 443  | 0.0.0.0/0 |

6. Instance launch hone ke baad usse connect karo:

   ```bash
   ssh -i your-key.pem ubuntu@<EC2-PUBLIC-IP>
   ```

---

## Step 2 — Docker & Docker Compose install karo (Ubuntu)

EC2 terminal mein ye commands chalao:

```bash
sudo apt update
sudo apt install -y ca-certificates curl gnupg

sudo install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | \
  sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
sudo chmod a+r /etc/apt/keyrings/docker.gpg

echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] \
https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo $VERSION_CODENAME) stable" | \
  sudo tee /etc/apt/sources.list.d/docker.list > /dev/null

sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io \
  docker-buildx-plugin docker-compose-plugin

# sudo ke bina docker chalane ke liye (ek baar logout/login karna padega)
sudo usermod -aG docker $USER
newgrp docker
```

Check karo:

```bash
docker --version
docker compose version
```

---

## Step 3 — Repo clone karo aur pehli baar build/run

```bash
git clone <YOUR_REPO_URL> doctor-report
cd doctor-report
```

Ab poora stack build karke background mein start karo:

```bash
docker compose up -d --build
```

Check karo ki containers chal rahe hain:

```bash
docker compose ps
docker compose logs -f app
```

Ab browser mein direct IP se app khul jaayega:

```
http://<EC2-PUBLIC-IP>
```

> Is stage par SSL nahi hai, sirf HTTP par IP se access kaam karega.
> Database `maactscan_data` volume mein `/app/data/data.db` par save hoga.

---

## Step 4 — DNS `A` record add karo

Apne domain provider (GoDaddy / Namecheap / Cloudflare / Route 53 etc.) ke DNS panel mein:

| Type | Name                         | Value            | TTL  |
| ---- | ---------------------------- | ---------------- | ---- |
| A    | `software`                   | `<EC2-PUBLIC-IP>`| 300  |

Matlab `software.maactscandiagnosticcentre.in` → aapke EC2 ka public IP.

Check karne ke liye (propagation mein 5–30 min lag sakte hain):

```bash
dig +short software.maactscandiagnosticcentre.in
```

Agar yahi EC2 IP return ho raha hai, to aage badho.

---

## Step 5 — HTTPS enable karo (Let's Encrypt / Certbot)

DNS propagate hone ke baad:

```bash
./init-ssl.sh
```

Custom email ke saath:

```bash
./init-ssl.sh you@example.com
```

Script ye kaam karta hai:

1. App + Nginx start karta hai (HTTP).
2. `certbot` se `software.maactscandiagnosticcentre.in` ka certificate issue karta hai.
3. `nginx/ssl.conf.template` ko `nginx/default.conf` par copy karta hai.
4. Nginx reload karta hai.

Ab HTTPS par app khulega:

```
https://software.maactscandiagnosticcentre.in
```

`certbot` container auto-renew kar raha hai har 12 ghante. Certificate ~90 din
mein expire hota hai, renewal automatic ho jaata hai.

> Note: `nginx/default.conf` pehle HTTP config hota hai. `init-ssl.sh` chalane ke
> baad wahi file HTTPS version se replace ho jaata hai. Agar server par direct
> IP (`http://<EC2-IP>`) se bhi access chahiye, to `ssl.conf.template` ka default
> `_` server block woh handle karta hai.

---

## Step 6 — Maintenance commands

### Logs dekho

```bash
docker compose logs -f            # saare services
docker compose logs -f app        # sirf app
docker compose logs -f nginx      # sirf nginx
docker compose logs -f certbot    # sirf SSL renewal
```

### Naya code deploy karo (update)

```bash
git pull
docker compose up -d --build
```

`data.db` volume separate hai, isliye update ke baad bhi data safe rehta hai.

### Standalone SSL renew (manual / force)

```bash
# normal renew (agar need ho)
docker compose run --rm --entrypoint certbot certbot renew

# force renew (testing ke liye, rate-limit ka dhyan rakho)
docker compose run --rm --entrypoint certbot certbot renew --force-renewal

# renew ke baad nginx reload
docker compose exec nginx nginx -s reload
```

### Database backup (`data.db` volume se)

```bash
mkdir -p ~/backups
docker compose cp app:/app/data/data.db ~/backups/data-$(date +%F).db
```

WAL files bhi ho sakti hain — chaho to poora data folder backup karo:

```bash
docker run --rm \
  -v doctor-report_maactscan_data:/data \
  -v "$PWD/backups":/backup \
  alpine tar czf /backup/maactscan-data-$(date +%F).tar.gz -C /data .
```

> Volume ka naam project folder ke hisaab se ho sakta hai. Exact naam dekhne ke liye:
> `docker volume ls`

### Restart / stop

```bash
docker compose restart          # sab restart
docker compose restart app      # sirf app
docker compose down             # stop (data volume safe rehta hai)
```

> `docker compose down -v` mat chalao — `-v` se volume (aur database) delete ho jaata hai.

---

## Troubleshooting

- **502 Bad Gateway** → `app` container start nahi hua. `docker compose logs app` dekho.
- **SSL issue fail** → DNS abhi propagate nahi hua, ya port 80 blocked hai. `dig` se IP check karo, Security Group verify karo.
- **Port already in use** → host par koi aur nginx/apache chal raha ho sakta hai. `sudo lsof -i :80` se check karo.
- **Data gayab lag raha hai** → confirm karo `docker compose ps` mein `app` ke paas `maactscan_data` volume mounted hai.
