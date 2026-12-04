from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator

Tag = Annotated[str, StringConstraints(min_length=1, max_length=40)]


class Suggestions(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    title: str | None = Field(max_length=160)
    extractedText: str | None = Field(max_length=2000)
    category: str | None = Field(max_length=40)
    tags: list[Tag] = Field(max_length=12)
    summary: str | None = Field(max_length=500)

    @field_validator("title", "extractedText", "category", "summary")
    @classmethod
    def reject_null_characters(cls, value: str | None) -> str | None:
        if value and "\0" in value:
            raise ValueError("Unexpected control character")
        return value or None

    @field_validator("tags")
    @classmethod
    def distinct_tags(cls, tags: list[str]) -> list[str]:
        if any("\0" in tag for tag in tags):
            raise ValueError("Unexpected control character")
        unique = {}
        for tag in tags:
            unique.setdefault(tag.casefold(), tag)
        return list(unique.values())


class AnalysisResult(BaseModel):
    suggestions: Suggestions | None
