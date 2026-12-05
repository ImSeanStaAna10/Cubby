import type { RequestHandler } from "express";
import type { AuthLocals } from "../../middleware/auth.js";
import { RequestError } from "../../middleware/errors.js";
import { readId } from "../cabinets/cabinets.validation.js";
import type { EntryService } from "./entries.service.js";
import {
  readEntryList,
  readEntryClassification,
  readEntryDestination,
  readEntryPage,
  readEntrySearch,
  readEntryUpdate,
  readMoviePreview,
  readNewEntry,
  readNewImageEntry,
} from "./entries.validation.js";
import { findMoviePoster } from "./movie-preview.js";
import type { AnalyzeImage } from "./smart-add.service.js";

type EntryHandler = RequestHandler<
  Record<string, string>,
  unknown,
  unknown,
  Record<string, unknown>,
  AuthLocals
>;

export function entryController(service: EntryService, analyze: AnalyzeImage) {
  const list: EntryHandler = async (request, response) => {
    const { shelfId, type, page, filters } = readEntryList(request.query);
    response.json(
      await service.list(
        response.locals.authUser.id,
        shelfId,
        type,
        page,
        filters,
      ),
    );
  };

  const listLabels: EntryHandler = async (_request, response) => {
    response.json(await service.listLabels(response.locals.authUser.id));
  };

  const search: EntryHandler = async (request, response) => {
    response.json(
      await service.search(
        response.locals.authUser.id,
        readEntrySearch(request.query),
      ),
    );
  };

  const classify: EntryHandler = async (request, response) => {
    const id = readId(request.params.entryId);
    response.json(
      await service.classify(
        response.locals.authUser.id,
        id,
        readEntryClassification(request.body),
      ),
    );
  };

  const move: EntryHandler = async (request, response) => {
    const id = readId(request.params.entryId);
    response.json(
      await service.move(
        response.locals.authUser.id,
        id,
        readEntryDestination(request.body),
      ),
    );
  };

  const listTrash: EntryHandler = async (request, response) => {
    const { type, page } = readEntryPage(request.query);
    response.json(
      await service.listTrash(response.locals.authUser.id, type, page),
    );
  };

  const create: EntryHandler = async (request, response) => {
    const { shelfId, fields, classification } = readNewEntry(request.body);
    response
      .status(201)
      .json(
        await service.create(
          response.locals.authUser.id,
          shelfId,
          fields,
          classification,
        ),
      );
  };

  const createImage: EntryHandler = async (request, response) => {
    if (!request.file) throw new RequestError(400, "Choose an image.", "image");
    response
      .status(201)
      .json(
        await service.createImage(
          response.locals,
          readNewImageEntry(request.body),
          request.file,
        ),
      );
  };

  const analyzeImage: EntryHandler = async (request, response) => {
    if (!request.file) throw new RequestError(400, "Choose an image.", "image");
    response.json(await analyze(request.file));
  };

  const readImage: EntryHandler = async (request, response) => {
    response.json(
      await service.readImage(response.locals, readId(request.params.entryId)),
    );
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
    await service.removePermanently(response.locals, id);
    response.status(204).end();
  };

  return {
    list,
    search,
    listLabels,
    classify,
    move,
    listTrash,
    create,
    createImage,
    analyzeImage,
    readImage,
    moviePreview,
    read,
    update,
    trash,
    restore,
    removePermanently,
  };
}
