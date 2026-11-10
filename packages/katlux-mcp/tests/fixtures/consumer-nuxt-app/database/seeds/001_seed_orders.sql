-- Fixture seed data
INSERT INTO orders (order_id, customer_name, tax_id, amount, status)
VALUES ('ord_101', 'Acme Corp', 'US-987654321', 1250.00, 'paid');

INSERT INTO orders (order_id, customer_name, tax_id, amount, status)
VALUES ('ord_102', 'Globex International', 'US-123456789', 5800.50, 'pending');

INSERT INTO admin_users (username, password_hash)
VALUES ('root', 'SECRET_SEED_LITERAL_HASH_DO_NOT_REVEAL');

