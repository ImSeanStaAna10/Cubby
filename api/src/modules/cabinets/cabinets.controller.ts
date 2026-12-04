import type { RequestHandler } from "express";
import { normalizeImage } from "../../media/normalize-image.js";
import type { AuthLocals } from "../../middleware/auth.js";
import { RequestError } from "../../middleware/errors.js";
import type { CabinetService } from "./cabinets.service.js";
import {
  readCabinetFields,
  readId,
  readPage,
  readShelfName,
  readShelfOrder,
} from "./cabinets.validation.js";

type CabinetHandler = RequestHandler<
  Record<string, string>,
  unknown,
  unknown,
  Record<string, unknown>,
  AuthLocals
>;

export function cabinetController(service: CabinetService) {
  function list(trash: boolean): CabinetHandler {
    return async (request, response) => {
      response.json(
        await service.list(
          response.locals.authUser.id,
          readPage(request.query),
          trash,
        ),
      );
    };
  }

  const create: CabinetHandler = async (request, response) => {
    const fields = readCabinetFields(request.body, true);
    response
      .status(201)
      .json(await service.create(response.locals.authUser.id, fields));
  };
  const read: CabinetHandler = async (request, response) => {
    response.json(
      await service.read(
        response.locals.authUser.id,
        readId(request.params.cabinetId),
      ),
    );
  };
  const update: CabinetHandler = async (request, response) => {
    const id = readId(request.params.cabinetId);
    const fields = readCabinetFields(request.body, false);
    response.json(
      await service.update(response.locals.authUser.id, id, fields),
    );
  };
  const trash: CabinetHandler = async (request, response) => {
    await service.trash(
      response.locals.authUser.id,
      readId(request.params.cabinetId),
    );
    response.status(204).end();
  };
  const restore: CabinetHandler = async (request, response) => {
    response.json(
      await service.restore(
        response.locals.authUser.id,
        readId(request.params.cabinetId),
      ),
    );
  };
  const removePermanently: CabinetHandler = async (request, response) => {
    const id = readId(request.params.cabinetId);
    if (
      request.query.confirm !== "true" ||
      Object.keys(request.query).length !== 1
    ) {
      throw new RequestError(
        400,
        "Set confirm=true to permanently delete this cabinet.",
      );
    }
    await service.removePermanently(response.locals, id);
    response.status(204).end();
  };
  const readPhoto: CabinetHandler = async (request, response) => {
    const id = readId(request.params.cabinetId);
    response.json(await service.readPhoto(response.locals, id));
  };
  const uploadPhoto: CabinetHandler = async (request, response) => {
    const id = readId(request.params.cabinetId);
    if (!request.file) throw new RequestError(400, "Choose a cabinet photo.");
    const image = await normalizeImage(request.file, 1024);
    response.json(await service.uploadPhoto(response.locals, id, image));
  };
  const clearPhoto: CabinetHandler = async (request, response) => {
    const id = readId(request.params.cabinetId);
    await service.clearPhoto(response.locals, id);
    response.status(204).end();
  };
  const listShelves: CabinetHandler = async (request, response) => {
    const id = readId(request.params.cabinetId);
    response.json(await service.listShelves(response.locals.authUser.id, id));
  };
  const createShelf: CabinetHandler = async (request, response) => {
    const id = readId(request.params.cabinetId);
    const name = readShelfName(request.body);
    response
      .status(201)
      .json(await service.createShelf(response.locals.authUser.id, id, name));
  };
  const listShelfObjects: CabinetHandler = async (request, response) => {
    response.json(
      await service.listShelfObjects(
        response.locals.authUser.id,
        readId(request.params.shelfId),
      ),
    );
  };
  const renameShelf: CabinetHandler = async (request, response) => {
    const id = readId(request.params.shelfId);
    const name = readShelfName(request.body);
    response.json(
      await service.renameShelf(response.locals.authUser.id, id, name),
    );
  };
  const removeShelf: CabinetHandler = async (request, response) => {
    await service.removeShelf(
      response.locals.authUser.id,
      readId(request.params.shelfId),
    );
    response.status(204).end();
  };
  const reorderShelves: CabinetHandler = async (request, response) => {
    const id = readId(request.params.cabinetId);
    const shelfIds = readShelfOrder(request.body);
    response.json(
      await service.reorderShelves(response.locals.authUser.id, id, shelfIds),
    );
  };
  return {
    listActive: list(false),
    listTrash: list(true),
    create,
    read,
    update,
    trash,
    restore,
    removePermanently,
    readPhoto,
    uploadPhoto,
    clearPhoto,
    listShelves,
    listShelfObjects,
    createShelf,
    renameShelf,
    removeShelf,
    reorderShelves,
  };
}
