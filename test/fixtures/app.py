import os
import sys
from pathlib import Path


def read_notes(folder):
    notes = []
    for name in os.listdir(folder):
        if name.endswith(".md"):
            notes.append(Path(folder, name).read_text())
    return notes


class Library:
    def __init__(self, folder):
        self.folder = folder
        self.notes = read_notes(folder)

    def count(self):
        return len(self.notes)

    @property
    def empty(self):
        return self.count() == 0


def main():
    lib = Library(sys.argv[1] if len(sys.argv) > 1 else ".")
    print(f"{lib.count()} notes")


if __name__ == "__main__":
    main()
