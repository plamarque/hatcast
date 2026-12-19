-- Each group receives its own snapshot. The default also covers legacy inserts during a mixed deployment.
-- Historical references keep their existing keys; no event or history table is rewritten.
ALTER TABLE troupes ADD COLUMN role_catalog TEXT NOT NULL DEFAULT '{
    "player": {"position":0,"label":"Comédien·ne","masculineLabel":"Comédien","feminineLabel":"Comédienne","pluralLabel":"Comédiens·nes","masculinePluralLabel":"Comédiens","femininePluralLabel":"Comédiennes","archived":false},
    "volunteer": {"position":1,"label":"Bénévole","masculineLabel":"Bénévole","feminineLabel":"Bénévole","pluralLabel":"Bénévoles","masculinePluralLabel":"Bénévoles","femininePluralLabel":"Bénévoles","archived":false},
    "mc": {"position":2,"label":"MC","masculineLabel":"MC","feminineLabel":"MC","pluralLabel":"MC","masculinePluralLabel":"MC","femininePluralLabel":"MC","archived":false},
    "dj": {"position":3,"label":"DJ","masculineLabel":"DJ","feminineLabel":"DJ","pluralLabel":"DJ","masculinePluralLabel":"DJ","femininePluralLabel":"DJ","archived":false},
    "referee": {"position":4,"label":"Arbitre","masculineLabel":"Arbitre","feminineLabel":"Arbitre","pluralLabel":"Arbitres","masculinePluralLabel":"Arbitres","femininePluralLabel":"Arbitres","archived":false},
    "assistant_referee": {"position":5,"label":"Assistant.e","masculineLabel":"Assistant","feminineLabel":"Assistante","pluralLabel":"Assistant.es","masculinePluralLabel":"Assistants","femininePluralLabel":"Assistantes","archived":false},
    "lighting": {"position":6,"label":"Lumière","masculineLabel":"Lumière","feminineLabel":"Lumière","pluralLabel":"Lumières","masculinePluralLabel":"Lumières","femininePluralLabel":"Lumières","archived":false},
    "coach": {"position":7,"label":"Coach","masculineLabel":"Coach","feminineLabel":"Coach","pluralLabel":"Coachs","masculinePluralLabel":"Coachs","femininePluralLabel":"Coachs","archived":false},
    "stage_manager": {"position":8,"label":"Régisseur.euse","masculineLabel":"Régisseur","feminineLabel":"Régisseuse","pluralLabel":"Régisseur.euses","masculinePluralLabel":"Régisseurs","femininePluralLabel":"Régisseuses","archived":false}
}';
