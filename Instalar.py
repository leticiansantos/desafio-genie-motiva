# Databricks notebook source
# MAGIC %md
# MAGIC # Desafio Genie Motiva · instalação
# MAGIC
# MAGIC Instala o app **neste workspace**, sem nada na sua máquina.
# MAGIC
# MAGIC | Como o kit chegou | O que fazer |
# MAGIC |---|---|
# MAGIC | **Git folder** | Abra o `databricks.yml`, clique em **Deploy** e rode o job **Desafio Genie Motiva · instalar** (▶ em *Bundle resources*). |
# MAGIC | **Zip importado** | Preencha os campos no topo deste notebook (ou deixe vazios) e clique em **Run all**. |
# MAGIC
# MAGIC Campos vazios usam `install/motiva-cliente.env`. Pode rodar de novo quando quiser: atualiza o que existe e não apaga
# MAGIC as perguntas, o feedback e os pontos das pessoas (ficam no Lakebase).
# MAGIC
# MAGIC **Quem roda** precisa criar schema no catálogo, app e projeto Lakebase (normalmente um admin do workspace).
# MAGIC O que depende de outro admin aparece no fim, com o comando exato. Passo a passo: `docs/instalacao.pdf`.

# COMMAND ----------

CAMPOS = [
    ("CATALOG", "Catálogo (vazio = motiva_desafio_genie)"),
    ("WAREHOUSE_ID", "ID do SQL warehouse (vazio = primeiro serverless)"),
    ("APP_NAME", "Nome do app"),
    ("LAKEBASE_PROJECT", "Projeto Lakebase"),
    ("PARTICIPANTES_GROUP", "Grupo dos participantes (users = todos)"),
    ("EMBAIXADORES", "E-mails dos embaixadores (vírgula)"),
    ("GENIE_SPACE_ID", "Agente Motiva em números (vazio = cria)"),
]
for nome, rotulo in CAMPOS:
    dbutils.widgets.text(nome, "", rotulo)

# COMMAND ----------

import json, os, re, shutil, time
from databricks.sdk import WorkspaceClient

w = WorkspaceClient()
NB = dbutils.notebook.entry_point.getDbutils().notebook().getContext().notebookPath().get()
ROOT = "/Workspace" + os.path.dirname(NB)
EU = w.current_user.me().user_name
HOST = w.config.host.rstrip("/")
WORKSPACE_ID = str(w.get_workspace_id())

def ler_env(caminho):
    env = {}
    for linha in open(caminho, encoding="utf-8"):
        linha = linha.strip()
        if linha and not linha.startswith("#") and "=" in linha:
            k, v = linha.split("=", 1)
            env[k.strip()] = v.strip()
    return env

ENV = ler_env(f"{ROOT}/install/motiva-cliente.env")
def cfg(nome, padrao=""):
    v = dbutils.widgets.get(nome).strip() if nome in dict(CAMPOS) else ""
    return v or ENV.get(nome, "").strip() or padrao

def api(metodo, caminho, corpo=None, query=None):
    return w.api_client.do(metodo, caminho, body=corpo, query=query) or {}

def existe(caminho, query=None):
    try:
        return api("GET", caminho, query=query)
    except Exception as e:
        if any(s in str(e).lower() for s in ("does not exist", "not found", "404")):
            return None
        raise

def esperar(f, ok, falha=lambda r: False, minutos=20, rotulo=""):
    fim = time.time() + minutos * 60
    while True:
        r = f()
        if ok(r):
            return r
        if falha(r) or time.time() > fim:
            raise RuntimeError(f"{rotulo}: {json.dumps(r)[:1500]}")
        time.sleep(10)

ler = lambda rel: open(f"{ROOT}/{rel}", encoding="utf-8").read()
NOME_OK = re.compile(r"^[A-Za-z0-9_]+$")
CATALOG = cfg("CATALOG", "motiva_desafio_genie")
SCHEMA_PUBLICO = cfg("SCHEMA_PUBLICO", "motiva_geral")
assert NOME_OK.match(CATALOG) and NOME_OK.match(SCHEMA_PUBLICO), "Catálogo e schema: só letras, números e _."
FQ_PUBLICO = f"{CATALOG}.{SCHEMA_PUBLICO}"
FQ_INSTALACAO = f"{CATALOG}.desafio_genie_instalacao"
APP_NAME = cfg("APP_NAME", "desafio-genie-motiva")
LAKEBASE_PROJECT = cfg("LAKEBASE_PROJECT", APP_NAME)
PG_SCHEMA = ENV.get("PG_SCHEMA") or "perguntas"
GRUPO = cfg("PARTICIPANTES_GROUP", "users")
UC_GRUPO = "account users" if GRUPO == "users" else GRUPO  # the workspace group "users" is "account users" in Unity Catalog
EMBAIXADORES = ",".join(e.strip().lower() for e in cfg("EMBAIXADORES", EU).split(",") if e.strip())
DATAS = {k: cfg(k) for k in ("ETAPA1_INICIO", "ETAPA1_FIM", "ETAPA2_INICIO", "ETAPA2_FIM")}

WAREHOUSE_ID = cfg("WAREHOUSE_ID")
if not WAREHOUSE_ID:
    whs = sorted(api("GET", "/api/2.0/sql/warehouses").get("warehouses", []), key=lambda x: (not x.get("enable_serverless_compute"), x.get("name", "")))
    assert whs, "Nenhum SQL warehouse neste workspace: crie um serverless pequeno e informe o ID."
    WAREHOUSE_ID = whs[0]["id"]

print(f"Workspace: {HOST} (id {WORKSPACE_ID})")
print(f"Destino: dados públicos em {FQ_PUBLICO} · app {APP_NAME} · Lakebase {LAKEBASE_PROJECT} · warehouse {WAREHOUSE_ID}")
print(f"Participantes: {GRUPO} ({UC_GRUPO} no Unity Catalog) · embaixadores: {EMBAIXADORES}")

# COMMAND ----------

def sql(stmts, rotulo="SQL", tolerante=False, parametros=None):
    for i, s in enumerate(stmts, 1):
        corpo = {"statement": s, "warehouse_id": WAREHOUSE_ID, "wait_timeout": "50s", "on_wait_timeout": "CONTINUE"}
        if parametros:
            corpo["parameters"] = parametros
        r = api("POST", "/api/2.0/sql/statements/", corpo)
        while r.get("status", {}).get("state") in ("PENDING", "RUNNING"):
            time.sleep(3)
            r = api("GET", f"/api/2.0/sql/statements/{r['statement_id']}")
        st = r.get("status", {})
        if st.get("state") != "SUCCEEDED":
            msg = f"[{rotulo} {i}/{len(stmts)}] falhou: {json.dumps(st.get('error', st))[:800]}\n{s[:300]}"
            if tolerante:
                print(msg)
                return None
            raise RuntimeError(msg)
    print(f"{rotulo}: {len(stmts)} comando(s) ok")
    return r

def estado_get(item):
    r = sql([f"SELECT valor FROM {FQ_INSTALACAO}.estado WHERE item = :item"], "Estado", parametros=[{"name": "item", "value": item}])
    linhas = (r or {}).get("result", {}).get("data_array") or []
    return linhas[0][0] if linhas else ""

def estado_set(item, valor):
    sql([f"MERGE INTO {FQ_INSTALACAO}.estado t USING (SELECT :item AS item, :valor AS valor) s ON t.item = s.item "
         "WHEN MATCHED THEN UPDATE SET valor = s.valor WHEN NOT MATCHED THEN INSERT *"], "Estado",
        parametros=[{"name": "item", "value": item}, {"name": "valor", "value": valor}])

PENDENTE = []
def pendencia(texto):
    """Records a step for another admin and prints it right away: an error later in the notebook must not hide it."""
    PENDENTE.append(texto)
    print("PENDÊNCIA (outro admin):\n- " + texto)

q = lambda nome: f"`{nome}`"

# COMMAND ----------

print("== 1. Catálogo e dados públicos do Motiva em números")
if not existe(f"/api/2.1/unity-catalog/catalogs/{CATALOG}"):
    if not sql([f"CREATE CATALOG IF NOT EXISTS {CATALOG} COMMENT 'Desafio Genie Motiva'"], "Catálogo", tolerante=True):
        raise RuntimeError(f"O catálogo {CATALOG} não existe e não pude criá-lo. Peça ao admin do metastore para criá-lo "
                           f"(CREATE CATALOG {CATALOG}) ou informe um catálogo existente no campo CATALOG.")
sql([f"CREATE SCHEMA IF NOT EXISTS {FQ_INSTALACAO} COMMENT 'Desafio Genie Motiva: estado da instalação (ids do agente)'",
     f"CREATE TABLE IF NOT EXISTS {FQ_INSTALACAO}.estado (item STRING, valor STRING)"], "Estado da instalação")
# Public and official Motiva data (3Q26 and 2025 results, 2025 Sustainability Report, official websites): 6 tables.
publico = ler("motiva/motiva-geral.sql").replace("motiva_desafio_genie.motiva_geral", FQ_PUBLICO)
sql([s.strip() for s in publico.split(";\n") if s.strip()], "Motiva em números")

# COMMAND ----------

print("== 2. Agente Motiva em números (Genie space)")
d = json.loads(ler("motiva/agente-motiva-em-numeros.json"))
espaco_obj = json.loads(json.dumps(d["serialized_space"], ensure_ascii=False).replace("{FQ}", FQ_PUBLICO))
espaco_obj.get("data_sources", {}).get("tables", []).sort(key=lambda t: t.get("identifier", ""))
espaco = json.dumps(espaco_obj, ensure_ascii=False)
SPACE_ID = cfg("GENIE_SPACE_ID") or estado_get("space_id")
if SPACE_ID and existe(f"/api/2.0/genie/spaces/{SPACE_ID}"):
    api("PATCH", f"/api/2.0/genie/spaces/{SPACE_ID}", {"serialized_space": espaco, "description": d["description"]})
else:
    SPACE_ID = api("POST", "/api/2.0/genie/spaces", {"warehouse_id": WAREHOUSE_ID, "serialized_space": espaco, "title": d["title"], "description": d["description"]})["space_id"]
estado_set("space_id", SPACE_ID)
print(f"space_id={SPACE_ID} ({d['title']})")

# COMMAND ----------

print("== 3. Acessos dos participantes")
LEITURA = [f"GRANT USE CATALOG ON CATALOG {CATALOG} TO {q(UC_GRUPO)}", f"GRANT USE SCHEMA, SELECT ON SCHEMA {FQ_PUBLICO} TO {q(UC_GRUPO)}"]
if not sql(LEITURA, f"Motiva em números para {UC_GRUPO}", tolerante=True):
    pendencia("Dono do catálogo (participantes leem os dados públicos):\n  " + ";\n  ".join(LEITURA) + ";")
# Genie One over MCP in the Unity Gateway: each person needs EXECUTE on system.ai.genie_one_mcp.
try:
    api("PATCH", "/api/2.1/unity-catalog/permissions/model_service/system.ai.genie_one_mcp", {"changes": [{"principal": UC_GRUPO, "add": ["EXECUTE"]}]})
    print(f"Genie One: EXECUTE em system.ai.genie_one_mcp para {UC_GRUPO}")
except Exception as e:
    print(f"Aviso: não consegui dar EXECUTE no Genie One ({str(e)[:200]})")
    pendencia(f"Admin do metastore ou do Unity Gateway: dar EXECUTE em system.ai.genie_one_mcp ao grupo {UC_GRUPO} "
              "(Unity Gateway → system.ai.genie_one_mcp → Permissions). Sem isso, o chat responde 'peça acesso ao Genie One'.")

# COMMAND ----------

print("== 4. Lakebase")
proj = existe(f"/api/2.0/postgres/projects/{LAKEBASE_PROJECT}")
if proj and proj.get("delete_time"):
    raise RuntimeError(f"O projeto Lakebase {LAKEBASE_PROJECT} foi apagado e ainda está na lixeira (7 dias). Recupere-o ou use outro LAKEBASE_PROJECT.")
if not proj:
    api("POST", "/api/2.0/postgres/projects", {}, query={"project_id": LAKEBASE_PROJECT})
branches = lambda: [b["name"] for b in api("GET", f"/api/2.0/postgres/projects/{LAKEBASE_PROJECT}/branches").get("branches", []) if b["name"].endswith("/production")]
BRANCH = esperar(branches, ok=bool, minutos=15, rotulo="Lakebase sem o branch production")[0]
dbs = esperar(lambda: api("GET", f"/api/2.0/postgres/{BRANCH}/databases").get("databases", []), ok=bool, minutos=10, rotulo="Lakebase sem banco")
if ENV.get("LAKEBASE_DATABASE"):
    DATABASE = ENV["LAKEBASE_DATABASE"]
elif len(dbs) == 1:
    DATABASE = dbs[0]["name"]
else:
    raise RuntimeError(f"O branch {BRANCH} tem {len(dbs)} bancos: informe LAKEBASE_DATABASE no install/motiva-cliente.env.")
print(f"{BRANCH} · {DATABASE}")

# COMMAND ----------

print("== 5. App")
APP_SRC = f"{ROOT}/app"
assert os.path.exists(f"{APP_SRC}/client/dist/index.html"), "O kit não tem o app compilado (app/client/dist)."
STAGE = f"/Workspace/Users/{EU}/.desafio-genie/{APP_NAME}/app"
shutil.rmtree(STAGE, ignore_errors=True)
shutil.copytree(APP_SRC, STAGE, ignore=shutil.ignore_patterns("node_modules", ".databricks", ".env", "dist", "*.test.ts"))
shutil.copytree(f"{APP_SRC}/client/dist", f"{STAGE}/client/dist")
# The platform builds only the server; the client goes compiled.
pk = json.load(open(f"{STAGE}/package.json", encoding="utf-8"))
pk["dependencies"].pop("@fontsource-variable/dm-sans", None)
pk["scripts"]["build"] = "npm run build:server"
json.dump(pk, open(f"{STAGE}/package.json", "w", encoding="utf-8"), indent=2)
v = lambda nome, valor: f"  - name: {nome}\n    value: \"{valor}\"\n"
app_yaml = ("command: ['npm', 'run', 'start']\nenv:\n  - name: LAKEBASE_ENDPOINT\n    valueFrom: postgres\n"
            + v("PG_SCHEMA", PG_SCHEMA) + v("EMBAIXADORES", EMBAIXADORES) + v("GENIE_ONE_WORKSPACE_ID", WORKSPACE_ID)
            + "".join(v(k, x) for k, x in DATAS.items() if x))
open(f"{STAGE}/app.yaml", "w", encoding="utf-8").write(app_yaml)

corpo = {"name": APP_NAME, "description": "Desafio Genie Motiva: perguntas ao Genie One, feedback dos dados e ranking",
         "resources": [{"name": "postgres", "postgres": {"branch": BRANCH, "database": DATABASE, "permission": "CAN_CONNECT_AND_CREATE"}}],
         # The chat calls Genie One over MCP in the Unity Gateway with each person's own token (OBO).
         "user_api_scopes": ["ai-gateway", "genie", "sql"]}
app = existe(f"/api/2.0/apps/{APP_NAME}")
if app:
    api("PATCH", f"/api/2.0/apps/{APP_NAME}", corpo)
else:
    api("POST", "/api/2.0/apps", corpo)
estado_app = lambda: api("GET", f"/api/2.0/apps/{APP_NAME}")
app = esperar(estado_app, ok=lambda r: r.get("compute_status", {}).get("state") in ("ACTIVE", "STOPPED"),
              falha=lambda r: r.get("compute_status", {}).get("state") == "ERROR", rotulo="Computação do app")
if app["compute_status"]["state"] == "STOPPED":
    api("POST", f"/api/2.0/apps/{APP_NAME}/start")
    app = esperar(estado_app, ok=lambda r: r.get("compute_status", {}).get("state") == "ACTIVE", rotulo="Início do app")
# Files just written through /Workspace take a moment to show up in the workspace API, which the deployment reads.
visivel = lambda: all(existe("/api/2.0/workspace/get-status", query={"path": f"{STAGE[len('/Workspace'):]}/{f}"}) for f in ("app.yaml", "package.json", "client/dist/index.html", "config/app.json"))
esperar(visivel, ok=bool, minutos=3, rotulo="Arquivos do app ainda não visíveis no workspace")
for tentativa in (1, 2):
    dep = api("POST", f"/api/2.0/apps/{APP_NAME}/deployments", {"source_code_path": STAGE, "mode": "SNAPSHOT"})
    dep = esperar(lambda: api("GET", f"/api/2.0/apps/{APP_NAME}/deployments/{dep['deployment_id']}"),
                  ok=lambda r: r.get("status", {}).get("state") in ("SUCCEEDED", "FAILED", "CANCELLED"), rotulo="Deploy do app")
    if dep["status"]["state"] == "SUCCEEDED":
        break
    if tentativa == 2:
        raise RuntimeError(f"Deploy do app falhou: {dep['status'].get('message', '')[:1500]}")
    time.sleep(30)
APP_URL = app.get("url", "")
SP = app.get("service_principal_client_id", "")
print(f"App: {APP_URL}")

# COMMAND ----------

print("== 6. Permissões no workspace")
NIVEL = {"CAN_VIEW": 1, "CAN_READ": 1, "CAN_USE": 2, "CAN_RUN": 2, "CAN_QUERY": 2, "CAN_MONITOR": 3, "CAN_EDIT": 3, "CAN_MANAGE": 4, "IS_OWNER": 5}

def acl(objeto, principal, nivel):
    """Gives `nivel` unless the principal already has that level or a higher one (a PATCH replaces the direct level)."""
    chave, alvo = next(iter(principal.items()))
    atual = 0
    for entrada in api("GET", f"/api/2.0/permissions/{objeto}").get("access_control_list", []):
        if entrada.get(chave) == alvo:
            atual = max([NIVEL.get(x.get("permission_level"), 0) for x in entrada.get("all_permissions", [])] + [atual])
    if atual < NIVEL[nivel]:
        api("PATCH", f"/api/2.0/permissions/{objeto}", {"access_control_list": [{**principal, "permission_level": nivel}]})

def acl_todos(principal, rotulo, objetos):
    falhas = []
    for objeto, nivel in objetos:
        try:
            acl(objeto, principal, nivel)
        except Exception as ex:
            falhas.append(objeto)
            print(f"Aviso: {rotulo} sem {nivel} em {objeto}: {str(ex)[:200]}")
    return falhas

OBJETOS = ((f"apps/{APP_NAME}", "CAN_USE"), (f"genie/{SPACE_ID}", "CAN_RUN"), (f"warehouses/{WAREHOUSE_ID}", "CAN_USE"))
if GRUPO:
    falhas = acl_todos({"group_name": GRUPO}, f"grupo {GRUPO}", OBJETOS)
    if falhas:
        pendencia(f"Admin do workspace: dar ao grupo {GRUPO} CAN_USE no app, CAN_RUN no Motiva em números e CAN_USE no warehouse (falhou em: {', '.join(falhas)}).")
    print(f"Grupo {GRUPO}: app (CAN USE), Motiva em números (CAN RUN), warehouse (CAN USE)")
for e in [x for x in EMBAIXADORES.split(",") if x]:
    falhas = acl_todos({"user_name": e}, f"embaixador {e}", OBJETOS)
    print(f"Embaixador {e}: " + ("ok" if not falhas else f"sem acesso em {', '.join(falhas)} (o usuário existe no workspace?)"))

# COMMAND ----------

resumo = f"Pronto. App: {APP_URL}\nAgente Motiva em números: {HOST}/genie/rooms/{SPACE_ID}"
if PENDENTE:
    resumo += "\n\nPeça a outros admins:\n- " + "\n- ".join(PENDENTE)
print(resumo)
dbutils.notebook.exit(json.dumps({"app_url": APP_URL, "space_id": SPACE_ID, "pendente": PENDENTE}, ensure_ascii=False))
