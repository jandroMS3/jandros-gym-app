INSERT INTO workouts (day_number, name) VALUES
    (1, 'Pecho y tríceps'),
    (2, 'Espalda y bíceps'),
    (3, 'Pierna completa'),
    (4, 'Hombro aislado'),
    (5, 'Bíceps y tríceps');

INSERT INTO exercises (workout_id, position, name, slug, sets, rep_min, rep_max, per_side)
SELECT w.id, e.position, e.name, e.slug, 3, 10, 12, e.per_side
FROM (VALUES
    (1, 1, 'Press banca',                                    'press-banca',                false),
    (1, 2, 'Press inclinado con mancuernas',                 'press-inclinado-mancuernas', false),
    (1, 3, 'Aperturas en polea',                             'aperturas-polea',            false),
    (1, 4, 'Extensión de tríceps en polea (cuerda)',         'triceps-polea-cuerda',       false),
    (1, 5, 'Extensión de tríceps por encima de la cabeza (cuerda)', 'triceps-sobre-cabeza-cuerda', false),
    (1, 6, 'Extensión de tríceps con cuerda unilateral',     'triceps-cuerda-unilateral',  true),

    (2, 1, 'Remo con barra',                                 'remo-barra',                 false),
    (2, 2, 'Remo en polea con agarre cerrado',               'remo-polea-cerrado',         false),
    (2, 3, 'Jalón al pecho',                                 'jalon-pecho',                false),
    (2, 4, 'Bíceps en banco con barra curva',                'biceps-banco-barra-curva',   false),
    (2, 5, 'Curl con mancuernas',                            'curl-mancuernas',            false),
    (2, 6, 'Curl con barra recta',                           'curl-barra-recta',           false),

    (3, 1, 'Sentadilla hack',                                'sentadilla-hack',            false),
    (3, 2, 'Extensión de cuádriceps',                        'extension-cuadriceps',       false),
    (3, 3, 'Abducción de caderas',                           'abduccion-caderas',          false),
    (3, 4, 'Curl femoral',                                   'curl-femoral',               false),
    (3, 5, 'Prensa de piernas',                              'prensa-piernas',             false),

    (4, 1, 'Crucifijo inverso con poleas',                   'crucifijo-inverso-poleas',   false),
    (4, 2, 'Elevación frontal',                              'elevacion-frontal',          false),
    (4, 3, 'Elevación lateral',                              'elevacion-lateral',          false),
    (4, 4, 'Press militar',                                  'press-militar',              false),

    (5, 1, 'Extensión de tríceps en polea (cuerda)',         'triceps-polea-cuerda',       false),
    (5, 2, 'Extensión de tríceps por encima de la cabeza (cuerda)', 'triceps-sobre-cabeza-cuerda', false),
    (5, 3, 'Extensión de tríceps en polea con barra',        'triceps-polea-barra',        false),
    (5, 4, 'Curl de bíceps con barra recta',                 'curl-barra-recta',           false),
    (5, 5, 'Curl de bíceps con mancuernas',                  'curl-mancuernas',            false),
    (5, 6, 'Bíceps en banco con barra curva',                'biceps-banco-barra-curva',   false)
) AS e(day_number, position, name, slug, per_side)
JOIN workouts w ON w.day_number = e.day_number;
