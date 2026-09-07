import os

from flask import Flask, Response, request
from flask_cors import CORS

from routes.chat import chat_bp

app = Flask(__name__)

ALLOWED_ORIGINS = [
    "http://127.0.0.1:5500",
    "http://localhost:5500",
    "https://urbancart-ai-assistant.vercel.app",
]

CORS(
    app,
    resources={
        r"/*": {
            "origins": ALLOWED_ORIGINS + ["*"]
        }
    },
    methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
    supports_credentials=False
)


@app.before_request
def handle_preflight():
    if request.method == "OPTIONS":
        response = Response(status=200)
        origin = request.headers.get("Origin")
        if origin:
            response.headers["Access-Control-Allow-Origin"] = origin if origin in ALLOWED_ORIGINS or origin == "*" else "*"
        else:
            response.headers["Access-Control-Allow-Origin"] = "*"
        response.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
        response.headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization"
        return response


app.register_blueprint(chat_bp)


@app.route("/")
def home():
    return {
        "message": "Welcome to UrbanCart AI Backend 🚀"
    }


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))

    app.run(
        host="0.0.0.0",
        port=port,
        debug=True
    )
