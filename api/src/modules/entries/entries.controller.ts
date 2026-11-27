import type { RequestHandler } from "express";
import type { AuthLocals } from "../../middleware/auth.js";
import { RequestError } from "../../middleware/errors.js";
import { readId } from "../cabinets/cabinets.validation.js";
import type { EntryService } from "./entries.service.js";
import {
  readEntryList,
  readEntryPage,
  readEntryUpdate,
  readMoviePreview,
  readNewEntry,
} from "./entries.validation.js";
import { findMoviePoster } from "./movie-preview.js";

type EntryHandler = RequestHandler<
  Record<string, string>,
  unknown,
  unknown,
  Record<string, unknown>,
  AuthLocals
>;

export function entryController(service: EntryService) {
  const list: EntryHandler = async (request, response) => {
    const { shelfId, type, page } = readEntryList(request.query);
    response.json(
      await service.list(response.locals.authUser.id, shelfId, type, page),
    );
  };

  const listTrash: EntryHandler = async (request, response) => {
    const { type, page } = readEntryPage(request.query);
    response.json(
      await service.listTrash(response.locals.authUser.id, type, page),
    );
  };

  const create: EntryHandler = async (request, response) => {
    const { shelfId, fields } = readNewEntry(request.body);
    response
      .status(201)
      .json(await service.create(response.locals.authUser.id, shelfId, fields));
  };

  const moviePreview: EntryHandler = async (request, response) => {
    const source = readMoviePreview(request.body);
    response.json({ posterUrl: await findMoviePoster(source) });
  };

  const read: EntryHandler = async (request, response) => {
    const id = readId(request.params.entryId);
    response.json(await service.read(response.locals.authUser.id, id));
  };

  const update: EntryHandler = async (request, response) => {
    const id = readId(request.params.entryId);
    response.json(
      await service.update(response.locals.authUser.id, id, (type) =>
        readEntryUpdate(request.body, type),
      ),
    );
  };

  const trash: EntryHandler = async (request, response) => {
    const id = readId(request.params.entryId);
    await service.trash(response.locals.authUser.id, id);
    response.status(204).end();
  };

  const restore: EntryHandler = async (request, response) => {
    const id = readId(request.params.entryId);
    response.json(await service.restore(response.locals.authUser.id, id));
  };

  const removePermanently: EntryHandler = async (request, response) => {
    const id = readId(request.params.entryId);
    if (
      request.query.confirm !== "true" ||
      Object.keys(request.query).length !== 1
    ) {
      throw new RequestError(
        400,
        "Set confirm=true to permanently delete this entry.",
      );
    }
    await service.removePermanently(response.locals.authUser.id, id);
    response.status(204).end();
  };

  return {
    list,
    listTrash,
    create,
    moviePreview,
    read,
    update,
    trash,
    restore,
    removePermanently,
  };
}
