"""Create the app's single login and make it the owner. Run: python3 scripts/create-owner.py"""
import json, os, secrets, ssl, sys, urllib.request, urllib.error

REF = "uutbtjgxxyumqrrxadbe"
API = f"https://api.supabase.com/v1/projects/{REF}"
TOKEN = json.load(open(".mcp.json"))["mcpServers"]["supabase"]["headers"]["Authorization"]

# python.org installs on macOS may lack certificates; use the system bundle.
CONTEXT = ssl.create_default_context(cafile="/etc/ssl/cert.pem" if os.path.exists("/etc/ssl/cert.pem") else None)

def call(url, headers, body=None):
    request = urllib.request.Request(
        url, data=None if body is None else json.dumps(body).encode(),
        headers={**headers, "Content-Type": "application/json", "User-Agent": "schema-setup"})
    try:
        return json.load(urllib.request.urlopen(request, timeout=60, context=CONTEXT))
    except urllib.error.HTTPError as error:
        sys.exit(f"HTTP {error.code}: {error.read().decode()[:300]}")

def sql(query):
    return call(f"{API}/database/query", {"Authorization": TOKEN}, {"query": query})

email = input("Email for your app login: ").strip().lower()
if "@" not in email or "'" in email:
    sys.exit("That does not look like an email address.")

if not sql(f"select 1 from auth.users where email = '{email}'"):
    password = secrets.token_urlsafe(12)
    keys = call(f"{API}/api-keys?reveal=true", {"Authorization": TOKEN})
    secret = next((k["api_key"] for k in keys if k.get("type") == "secret"), None) \
        or next(k["api_key"] for k in keys if k["name"] == "service_role")
    headers = {"apikey": secret}
    if secret.startswith("eyJ"):
        headers["Authorization"] = f"Bearer {secret}"
    call(f"https://{REF}.supabase.co/auth/v1/admin/users", headers,
         {"email": email, "password": password, "email_confirm": True})
    print(f"User created. Your password (save it now, it is shown once): {password}")
else:
    print("User already exists; password unchanged.")

sql(f"insert into app_owner select id from auth.users where email = '{email}' on conflict do nothing")
print("Done. You can now sign in to the app.")
