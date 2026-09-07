import json
from pathlib import Path

PRODUCT_PATH = Path(__file__).parent.parent / "data" / "products.json"


def get_products():
    with open(PRODUCT_PATH, "r", encoding="utf-8") as file:
        return json.load(file)


def find_product(message):
    lowered = message.lower()
    return next(
        (product for product in get_products() if product["name"].lower() in lowered),
        None
    )


def answer_product_question(message):
    product = find_product(message)
    if not product:
        return None

    lowered = message.lower()
    if not any(word in lowered for word in (
        "price", "cost", "how much", "available", "availability", "stock",
        "detail", "details", "spec", "specification", "what is", "tell me about"
    )):
        return None

    availability = "in stock" if product["stock"] > 0 else "currently out of stock"

    if any(word in lowered for word in ("price", "cost", "how much")):
        return f'{product["name"]} costs ${product["price"]:.2f}. It is {availability}.'

    if any(word in lowered for word in ("available", "availability", "stock")):
        return f'{product["name"]} is {availability} ({product["stock"]} available).'

    return (
        f'{product["name"]} is a {product["brand"]} {product["category"]} priced at '
        f'${product["price"]:.2f}. Key details: {product["description"]}. '
        f'It is {availability}.'
    )